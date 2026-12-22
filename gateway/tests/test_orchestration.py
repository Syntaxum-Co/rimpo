"""Retries, concurrency, expiry, budgets and permission across the orchestration code."""

import asyncio
import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from conftest import ADMIN, ALICE, BOB, DOUBLE, HELPER, OPERATOR_TOKEN, ROOM

from rimpo_gateway.approvals import APPROVAL_TTL, OPERATOR, ToolCall
from rimpo_gateway.autonomous_tools import Principal
from rimpo_gateway.models import MAX_QUEUE_AGE, Completion, Invocation

pytestmark = pytest.mark.asyncio

OWNER = Principal(workspace="acme", team=ROOM, user=ALICE, agent=HELPER)
APPROVERS = {ADMIN, OPERATOR}
CALL = ToolCall(
    agent_id="helper",
    room_id=ROOM,
    requester=BOB,
    tool_id="a" * 64,
    tool_version=1,
    tool_name="double",
    risk="low",
    parameters={"value": 4},
)


def text(response):
    return response["result"]["content"][0]["text"]


def answer(value, tokens=1):
    return Completion(
        text=value if isinstance(value, str) else json.dumps(value),
        prompt_tokens=tokens,
        completion_tokens=0,
    )


def script(gateway, *steps):
    """The provider returns one step per turn; the last one repeats."""
    remaining = list(steps)

    async def complete(agent, prompt):
        step = remaining.pop(0) if len(remaining) > 1 else remaining[0]
        if isinstance(step, Exception):
            raise step
        return answer(step)

    gateway.provider.answer = complete


async def ask(gateway, agent, event="$one", prompt="Hello"):
    await gateway.store.enqueue(
        agent, Invocation(event_id=event, room_id=ROOM, sender=ALICE, prompt=prompt)
    )
    return await gateway.store.claim()


async def status(gateway):
    return (await gateway.store.history("helper"))[0]["status"]


async def backdate(gateway, identifier, age):
    """Move a record into the past, as if that much time had gone by."""
    await gateway.store.approvals.records.update_one(
        {"_id": identifier},
        {"$set": {"expires_at": datetime.now(UTC) + APPROVAL_TTL - age}},
    )


# Approvals


async def test_concurrent_requests_decisions_and_uses_take_effect_once(gateway):
    approvals = gateway.store.approvals
    created = await asyncio.gather(*(approvals.request(CALL) for _ in range(20)))
    (request,) = [item for item in created if item]

    decisions = await asyncio.gather(
        *(
            approvals.decide(request.id, ADMIN, "approve" if index % 2 else "deny")
            for index in range(20)
        )
    )
    (decided,) = [item for item in decisions if item]
    assert (await approvals.get(request.id)).status == decided.status

    await approvals.records.delete_many({})
    request = await approvals.request(CALL)
    await approvals.decide(request.id, ADMIN, "approve")
    used = await asyncio.gather(
        *(approvals.consume(CALL, APPROVERS, f"run{index}") for index in range(20))
    )
    assert sum(used) == 1
    assert (await approvals.get(request.id)).run_id == f"run{used.index(True)}"


async def test_concurrent_calls_share_one_request_and_one_run(gateway):
    await gateway.configure(mcp={"enabled": True}, daily_request_limit=100)
    tool_id = await gateway.publish()
    name = f"double-v1-{tool_id[:16]}"
    await asyncio.gather(*(gateway.call(name, {"value": 4}) for _ in range(10)))
    (request,) = await gateway.store.approvals.pending()
    await gateway.store.approvals.decide(request.id, ADMIN, "approve")
    results = await asyncio.gather(
        *(gateway.call(name, {"value": 4}) for _ in range(10))
    )
    assert sum(not item["result"]["isError"] for item in results) == 1
    assert (await gateway.engine.registry.metrics(tool_id, 1))["executions"] == 1


async def test_expired_approvals_cannot_be_decided_or_used(gateway):
    approvals = gateway.store.approvals
    request = await approvals.request(CALL)
    await backdate(gateway, request.id, APPROVAL_TTL)
    assert await approvals.pending() == []
    assert await approvals.decide(request.id, ADMIN, "approve") is None

    # Approved in time, used too late. The next call starts over with a new request.
    assert await approvals.current(CALL, APPROVERS) is None
    assert (await approvals.get(request.id)).status == "expired"
    late = await approvals.request(CALL)
    assert late.id != request.id
    await approvals.decide(late.id, ADMIN, "approve")
    await backdate(gateway, late.id, APPROVAL_TTL + timedelta(seconds=1))
    assert not await approvals.consume(CALL, APPROVERS, "run")
    assert await approvals.current(CALL, APPROVERS) is None


@pytest.mark.parametrize(
    "change",
    [
        {"agent_id": "other"},
        {"room_id": "!other:test"},
        {"requester": ALICE},
        {"tool_id": "b" * 64},
        {"tool_version": 2},
        {"risk": "high"},
        {"parameters": {"value": 5}},
        {"parameters": {"value": 4, "extra": None}},
        {"parameters": {"value": "4"}},
    ],
)
async def test_an_approval_does_not_cover_any_other_call(gateway, change):
    approvals = gateway.store.approvals
    request = await approvals.request(CALL)
    await approvals.decide(request.id, ADMIN, "approve")
    other = CALL.model_copy(update=change)
    assert await approvals.current(other, APPROVERS) is None
    assert not await approvals.consume(other, APPROVERS, "run")
    assert await approvals.consume(CALL, APPROVERS, "run")


async def test_pending_and_denied_requests_cannot_be_used(gateway):
    approvals = gateway.store.approvals
    request = await approvals.request(CALL)
    assert not await approvals.consume(CALL, APPROVERS, "run")
    await approvals.decide(request.id, ADMIN, "deny")
    assert not await approvals.consume(CALL, APPROVERS, "run")
    assert (await approvals.get(request.id)).status == "denied"


async def test_access_lost_while_waiting_for_a_slot_stops_the_call(gateway):
    await gateway.configure()
    tool_id = await gateway.publish()
    slots = gateway.mcp.runs
    while not slots.locked():
        await slots.acquire()
    call = asyncio.create_task(gateway.call(f"double-v1-{tool_id[:16]}", {"value": 4}))
    try:
        async with asyncio.timeout(5):
            while not slots._waiters:
                await asyncio.sleep(0.01)
        gateway.matrix.members[ROOM].remove(BOB)
    finally:
        slots.release()
    assert (await call)["error"]["message"] == "access denied"
    assert (await gateway.engine.registry.metrics(tool_id, 1))["executions"] == 0


async def test_people_without_permission_cannot_use_any_review_route(gateway):
    await gateway.configure(mcp={"enabled": True})
    tool_id = await gateway.publish()
    request = await gateway.store.approvals.request(CALL)
    before = await gateway.engine.registry.get(tool_id)
    routes = [
        ("GET", "/approvals", None),
        ("GET", "/audit", None),
        ("POST", f"/approvals/{request.id}/decision", {"decision": "approve"}),
        ("POST", f"/tools/{tool_id}/approve", {"version": 1, "scope": "workspace"}),
        ("POST", f"/tools/{tool_id}/rollback", {"version": 1}),
    ]
    for method, path, body in routes:
        for prefix, token, expected in (
            ("/v1/workspace", "bob", 403),
            ("/v1/workspace", None, 401),
            ("/v1", "admin", 401),
            ("/v1", OPERATOR_TOKEN[:-1], 401),
            ("/v1", None, 401),
        ):
            headers = {"Authorization": f"Bearer {token}"} if token else {}
            response = await gateway.http.request(
                method, prefix + path, headers=headers, json=body
            )
            assert response.status_code == expected, (method, prefix + path, token)
    assert (await gateway.store.approvals.get(request.id)).status == "pending"
    assert await gateway.engine.registry.get(tool_id) == before
    assert await gateway.store.audit.page(None, 10) == []


# Budgets


async def test_room_requests_and_mcp_calls_share_one_daily_budget(gateway):
    agent = await gateway.configure(daily_request_limit=3)
    name = f"double-v1-{(await gateway.publish())[:16]}"
    script(gateway, "Hi")
    await gateway.worker.execute(await ask(gateway, agent))
    assert await status(gateway) == "completed"
    results = await asyncio.gather(
        *(gateway.call(name, {"value": index}) for index in range(6))
    )
    assert sum(not item["result"]["isError"] for item in results) == 2
    await gateway.worker.execute(await ask(gateway, agent, "$two"))
    assert await status(gateway) == "rate_limited"
    assert len(gateway.provider.calls) == 1


async def test_a_run_stops_when_the_daily_budget_runs_out(gateway):
    agent = await gateway.configure(daily_request_limit=3)
    script(gateway, {"tool": "list_tools"})
    await gateway.worker.execute(await ask(gateway, agent))
    assert len(gateway.provider.calls) == 3
    assert "execution budget" in gateway.matrix.answers[0]["body"]
    (row,) = await gateway.store.history("helper")
    assert row["usage"]["prompt_tokens"] == 3


async def test_concurrent_reservations_never_exceed_the_limit(gateway):
    agent = await gateway.configure(daily_request_limit=7)
    granted = await asyncio.gather(*(gateway.worker.reserve(agent) for _ in range(50)))
    assert sum(granted) == 7
    # Lowering the limit applies at once; the count is not reset.
    lowered = agent.model_copy(update={"daily_request_limit": 5})
    assert not await gateway.worker.reserve(lowered)


# Queue, retries and expiry


async def test_each_request_is_claimed_once_and_redelivery_is_ignored(gateway):
    agent = await gateway.configure()
    invocation = Invocation(event_id="$one", room_id=ROOM, sender=ALICE, prompt="Hi")
    queued = await asyncio.gather(
        *(gateway.store.enqueue(agent, invocation) for _ in range(10))
    )
    assert sum(queued) == 1
    claims = await asyncio.gather(*(gateway.store.claim() for _ in range(10)))
    assert sum(job is not None for job in claims) == 1
    # Neither a claimed nor a finished request comes back when Matrix resends it.
    assert not await gateway.store.enqueue(agent, invocation)
    (job,) = [job for job in claims if job]
    script(gateway, "Hi")
    await gateway.worker.execute(job)
    assert not await gateway.store.enqueue(agent, invocation)
    assert await gateway.store.claim() is None


async def test_requests_that_waited_too_long_are_not_sent_to_the_provider(gateway):
    agent = await gateway.configure()
    script(gateway, "Hi")
    jobs = gateway.store.jobs
    old = datetime.now(UTC) - MAX_QUEUE_AGE - timedelta(seconds=1)
    await gateway.store.enqueue(
        agent, Invocation(event_id="$one", room_id=ROOM, sender=ALICE, prompt="Hi")
    )
    await jobs.update_many({}, {"$set": {"created_at": old, "pending_until": old}})
    assert await gateway.store.claim() is None
    (row,) = await jobs.find().to_list()
    assert row["status"] == "expired" and "prompt" not in row

    # Claimed in time but only started later.
    job = await ask(gateway, agent, "$two")
    await gateway.worker.execute({**job, "created_at": old})
    assert (await jobs.find_one({"_id": job["_id"]}))["status"] == "expired"
    assert gateway.provider.calls == []


async def test_a_transient_homeserver_error_does_not_lose_a_paid_answer(
    gateway, monkeypatch
):
    monkeypatch.setattr("rimpo_gateway.worker.RETRY_DELAY", 0)
    agent = await gateway.configure()
    script(gateway, "The answer")
    gateway.matrix.fail_sends = 2
    await gateway.worker.execute(await ask(gateway, agent))
    assert await status(gateway) == "completed"
    assert len(gateway.provider.calls) == 1
    assert [kind for _, kind, _ in gateway.matrix.sent] == [
        "m.room.message",
        "com.rimpo.agent.report",
    ]


async def test_delivery_retries_are_bounded_and_recheck_access(gateway, monkeypatch):
    monkeypatch.setattr("rimpo_gateway.worker.RETRY_DELAY", 0)
    agent = await gateway.configure()
    script(gateway, "The answer")
    gateway.matrix.fail_sends = 5
    job = await ask(gateway, agent)
    with pytest.raises(httpx.HTTPStatusError):
        await gateway.worker.execute(job)
    assert gateway.matrix.fail_sends == 2

    gateway.matrix.fail_sends = 1
    gateway.matrix.on_failure = lambda: gateway.matrix.members[ROOM].discard(ALICE)
    job = await ask(gateway, agent, "$two")
    await gateway.worker.execute(job)
    row = await gateway.store.jobs.find_one({"_id": job["_id"]})
    assert row["status"] == "delivery_denied"
    assert gateway.matrix.sent == []


async def test_access_lost_during_a_run_stops_the_answer(gateway):
    agent = await gateway.configure()

    async def leave(agent, prompt):
        gateway.matrix.members[ROOM].discard(ALICE)
        return answer("Private")

    gateway.provider.answer = leave
    await gateway.worker.execute(await ask(gateway, agent))
    assert await status(gateway) == "delivery_denied"
    assert gateway.matrix.sent == []


async def test_a_failing_provider_is_not_called_again(gateway):
    agent = await gateway.configure()
    script(gateway, RuntimeError("provider down"))
    await gateway.store.enqueue(
        agent, Invocation(event_id="$one", room_id=ROOM, sender=ALICE, prompt="Hi")
    )
    loop = asyncio.create_task(gateway.worker.execution_loop())
    try:
        async with asyncio.timeout(5):
            while await status(gateway) != "failed":
                await asyncio.sleep(0.02)
        await asyncio.sleep(0.2)
    finally:
        loop.cancel()
    assert len(gateway.provider.calls) == 1


# Values that JSON allows and BSON does not


@pytest.mark.parametrize(
    "arguments", [{"value": 2**70}, {"value": 1, "a\0b": 2}, {"value": "\ud800"}]
)
async def test_arguments_mongodb_cannot_hold_do_not_break_a_run(gateway, arguments):
    agent = await gateway.configure()
    draft = {
        "name": "first",
        "description": "Return the first value",
        "source": 'arguments["value"]',
        "cases": [{"arguments": arguments, "expected": arguments["value"]}],
    }
    script(gateway, {"tool": "create_tool", "draft": draft}, "Done anyway")
    await gateway.worker.execute(await ask(gateway, agent))
    assert await status(gateway) == "completed"
    assert "Done anyway" in gateway.matrix.answers[0]["body"]


async def test_mcp_arguments_mongodb_cannot_hold_are_recorded(gateway):
    await gateway.configure(mcp={"enabled": True})
    name = f"double-v1-{(await gateway.publish())[:16]}"
    waiting = await gateway.call(name, {"value": 2**70})
    assert "approval required" in text(waiting)
    (request,) = await gateway.store.approvals.pending()
    assert request.parameters == {"value": 2**70}
    listed = await gateway.http.get(
        "/v1/approvals", headers={"Authorization": f"Bearer {OPERATOR_TOKEN}"}
    )
    assert listed.json()[0]["parameters"] == {"value": 2**70}
    await gateway.store.approvals.decide(request.id, ADMIN, "approve")
    result = (await gateway.call(name, {"value": 2**70}))["result"]
    assert result["structuredContent"] == {"result": 2**71}


# Tool registry


async def test_approving_and_rolling_back_at_once_leaves_one_outcome(gateway):
    await gateway.configure()
    tool_id = await gateway.publish()
    from rimpo_gateway.autonomous_tools import AutonomousTools

    await gateway.engine.request_publication(OWNER, tool_id, "team", AutonomousTools())
    headers = {"Authorization": f"Bearer {OPERATOR_TOKEN}"}
    approve, rollback = await asyncio.gather(
        gateway.http.post(
            f"/v1/tools/{tool_id}/approve",
            headers=headers,
            json={"version": 1, "scope": "team"},
        ),
        gateway.http.post(
            f"/v1/tools/{tool_id}/rollback", headers=headers, json={"version": 1}
        ),
    )
    tool = await gateway.engine.registry.get(tool_id)
    assert 200 in {approve.status_code, rollback.status_code}
    assert {approve.status_code, rollback.status_code} <= {200, 404, 409}
    if rollback.status_code == 200 and approve.status_code != 200:
        assert tool.published is None
    assert tool.pending is None
    assert DOUBLE.name == tool.version(1).name
