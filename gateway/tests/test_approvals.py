import json

import pytest
import pytest_asyncio
from conftest import ADMIN, ALICE, BOB, DOUBLE, OPERATOR_TOKEN, ROOM

from rimpo_gateway.app import app
from rimpo_gateway.approvals import REDACTED, redact

pytestmark = pytest.mark.asyncio

ECHO = DOUBLE.model_copy(
    update={
        "name": "echo",
        "source": 'arguments["note"]',
        "cases": (
            DOUBLE.cases[0].model_copy(
                update={"arguments": {"note": "a", "password": "b"}, "expected": "a"}
            ),
        ),
    }
)
OPERATOR = {"Authorization": f"Bearer {OPERATOR_TOKEN}"}


def session(user):
    return {"Authorization": f"Bearer {user}"}


def text(response):
    return response["result"]["content"][0]["text"]


@pytest_asyncio.fixture
async def name(gateway):
    # The default: every call needs an administrator.
    await gateway.configure(mcp={"enabled": True})
    return f"double-v1-{(await gateway.publish())[:16]}"


async def decide(gateway, identifier, decision="approve", user="admin"):
    return await gateway.http.post(
        f"/v1/workspace/approvals/{identifier}/decision",
        headers=session(user),
        json={"decision": decision},
    )


async def pending(gateway):
    response = await gateway.http.get(
        "/v1/workspace/approvals", headers=session("admin")
    )
    assert response.status_code == 200
    return response.json()


async def test_one_approval_allows_exactly_one_run_of_the_same_call(gateway, name):
    assert "approval required" in text(await gateway.call(name, {"value": 4}))
    # Repeating the call does not add a request, and neither does it run.
    assert "approval required" in text(await gateway.call(name, {"value": 4}))
    (request,) = await pending(gateway)
    assert request["version"] == 1
    assert request["requester"] == BOB
    assert request["room_id"] == ROOM
    assert request["risk"] == "low"
    assert request["parameters"] == {"value": 4}
    assert "open_key" not in request

    decided = (await decide(gateway, request["id"])).json()
    assert (decided["status"], decided["decided_by"]) == ("approved", ADMIN)
    # Other parameters or another person need their own approval.
    assert "approval required" in text(await gateway.call(name, {"value": 5}))
    other = await gateway.call(name, {"value": 4}, user="alice")
    assert "approval required" in text(other)

    result = (await gateway.call(name, {"value": 4}))["result"]
    assert result["structuredContent"] == {"result": 8}
    assert "approval required" in text(await gateway.call(name, {"value": 4}))
    used = await gateway.store.approvals.get(request["id"])
    assert used.status == "consumed" and used.run_id
    assert (await decide(gateway, request["id"])).status_code == 409


async def test_only_another_current_administrator_can_approve(
    gateway, name, monkeypatch
):
    monkeypatch.setattr(app.state, "workspace_admins", {ADMIN, ALICE})
    await gateway.call(name, {"value": 4}, user="alice")
    (request,) = await pending(gateway)
    identifier = request["id"]

    assert (await decide(gateway, identifier, user="bob")).status_code == 403
    assert (await decide(gateway, identifier, user="carol")).status_code == 403
    # Alice administers the workspace, but her MCP client uses the same session.
    assert (await decide(gateway, identifier, user="alice")).status_code == 403
    assert (await decide(gateway, identifier, user=OPERATOR_TOKEN)).status_code == 403
    gateway.matrix.revoked.add(ADMIN)
    assert (await decide(gateway, identifier)).status_code == 401
    gateway.matrix.revoked.clear()
    monkeypatch.setattr(app.state, "workspace_admins", {ALICE})
    assert (await decide(gateway, identifier)).status_code == 403
    assert (await gateway.store.approvals.get(identifier)).status == "pending"

    # Losing the permission after approving voids the approval.
    monkeypatch.setattr(app.state, "workspace_admins", {ADMIN, ALICE})
    assert (await decide(gateway, identifier)).status_code == 200
    monkeypatch.setattr(app.state, "workspace_admins", {ALICE})
    refused = await gateway.call(name, {"value": 4}, user="alice")
    assert "approval required" in text(refused)
    assert (await gateway.store.approvals.get(identifier)).status == "expired"


async def test_operator_can_decide_and_a_denial_holds(gateway, name):
    await gateway.call(name, {"value": 4})
    (request,) = await pending(gateway)
    path = f"/v1/approvals/{request['id']}/decision"
    assert (await gateway.http.post(path, json={"decision": "deny"})).status_code == 401
    denied = await gateway.http.post(path, headers=OPERATOR, json={"decision": "deny"})
    assert denied.json()["decided_by"] == "operator"
    # Asking again does not reopen the question until the request expires.
    assert "denied" in text(await gateway.call(name, {"value": 4}))
    assert await pending(gateway) == []
    late = await gateway.http.post(path, headers=OPERATOR, json={"decision": "approve"})
    assert late.status_code == 409
    unknown = f"/v1/approvals/{'0' * 32}/decision"
    missing = await gateway.http.post(
        unknown, headers=OPERATOR, json={"decision": "deny"}
    )
    assert missing.status_code == 404


async def test_policy_is_rechecked_when_an_approval_is_used(gateway, name):
    await gateway.call(name, {"value": 4})
    (request,) = await pending(gateway)
    await decide(gateway, request["id"])
    gateway.matrix.members[ROOM].remove(BOB)
    denied = await gateway.call(name, {"value": 4})
    assert denied["error"]["message"] == "access denied"
    assert (await gateway.store.approvals.get(request["id"])).status == "approved"


async def test_secrets_are_redacted_and_the_digest_still_binds_them(gateway):
    await gateway.configure(mcp={"enabled": True})
    name = f"echo-v1-{(await gateway.publish(ECHO))[:16]}"
    secret = "hunter2-correct-horse"
    token = "syt_Ym9i_abcdefghijkl_123456"
    arguments = {"note": f"use Bearer {token}", "password": secret}
    await gateway.call(name, arguments)
    (request,) = await pending(gateway)
    assert request["parameters"] == {"note": f"use {REDACTED}", "password": REDACTED}
    await decide(gateway, request["id"])
    changed = await gateway.call(name, {**arguments, "password": "something else"})
    assert "approval required" in text(changed)
    result = (await gateway.call(name, arguments))["result"]
    assert result["structuredContent"]["result"] == arguments["note"]

    database = gateway.store.jobs.database
    dump = ""
    for collection in ("approvals", "audit_log"):
        dump += str([item async for item in database[collection].find()])
    assert "echo" in dump
    assert secret not in dump and token not in dump


async def test_audit_trail_records_decisions_in_order(gateway, name):
    await gateway.call(name, {"value": 4})
    (request,) = await pending(gateway)
    await decide(gateway, request["id"])
    await gateway.call(name, {"value": 4})
    path = "/v1/workspace/audit"
    assert (await gateway.http.get(path)).status_code == 401
    assert (await gateway.http.get(path, headers=session("bob"))).status_code == 403
    entries = (await gateway.http.get(path, headers=session("admin"))).json()
    assert [(e["action"], e["outcome"], e["actor"]) for e in reversed(entries)] == [
        ("approval.request", "ok", BOB),
        ("approval.decide", "approved", ADMIN),
        ("tool.run", "started", BOB),
        ("tool.run", "ok", BOB),
    ]
    assert all(entry["version"] == 1 and entry["created_at"] for entry in entries)
    # The approval names the run it was spent on.
    used = await gateway.store.approvals.get(request["id"])
    assert used.run_id == entries[0]["target"] == entries[1]["target"]
    older = await gateway.http.get(
        path, headers=session("admin"), params={"before": entries[1]["id"], "limit": 1}
    )
    assert [entry["id"] for entry in older.json()] == [entries[2]["id"]]
    injected = await gateway.http.get(
        path, headers=session("admin"), params={"before": '{"$gt":""}'}
    )
    assert injected.status_code == 422


async def test_a_run_that_cannot_be_audited_does_not_happen(
    gateway, monkeypatch, caplog
):
    await gateway.configure()
    tool_id = await gateway.publish()

    async def unavailable(entry):
        raise OSError("mongodb://internal-host is down")

    monkeypatch.setattr(gateway.store.audit, "add", unavailable)
    response = await gateway.rpc(
        "tools/call", {"name": f"double-v1-{tool_id[:16]}", "arguments": {"value": 4}}
    )
    assert "internal-host" not in response.text + caplog.text
    assert "error" in response.json()
    assert (await gateway.engine.registry.metrics(tool_id, 1))["executions"] == 0


async def test_redaction_covers_nested_values_and_keeps_ordinary_text():
    clean = {"value": 4, "items": ["plain", {"city": "Recife"}], "flag": None}
    assert redact(clean) == clean
    masked = json.dumps(
        redact(
            {
                "API-Key": "k1-visible",
                "nested": [{"access_token": 12345}, "sk-abcdefghijklmnopqrstuv"],
                "url": "https://user:pw-visible@example.org/x",
                "pem": "-----BEGIN PRIVATE KEY-----\nMIIvisible\n",
                "ghp_abcdefghijklmnopqrstuvwxyz": 1,
            }
        )
    )
    for leaked in ("visible", "12345", "sk-abc", "ghp_abc"):
        assert leaked not in masked
    assert "example.org" in masked
