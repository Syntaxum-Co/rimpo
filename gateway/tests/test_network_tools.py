import asyncio
import json

import httpx
import pytest
from conftest import ALICE, BOB, HELPER, ROOM
from test_approvals import decide, pending, session, text

from rimpo_gateway.autonomous_tools import AutonomousTools, Draft, Principal
from rimpo_gateway.autonomous_tools.engine import ToolUnavailable
from rimpo_gateway.autonomous_tools.loop import Budget
from rimpo_gateway.autonomous_tools.network import (
    MAX_RESPONSE_BYTES,
    Network,
    network_client,
    parse_hosts,
)
from rimpo_gateway.autonomous_tools.sandbox import MontySandbox, SandboxError
from rimpo_gateway.models import Completion, Invocation
from rimpo_gateway.worker import Run

pytestmark = pytest.mark.asyncio

HOST = "https://api.example.org"
WEATHER = Draft.model_validate(
    {
        "name": "weather",
        "description": "Temperature in a city",
        "source": (f'fetch_json("{HOST}/v1?city=" + arguments["city"])["celsius"]'),
        "permissions": [HOST],
        "cases": [
            {
                "arguments": {"city": "Recife"},
                "expected": 28,
                "responses": {f"{HOST}/v1?city=Recife": {"celsius": 28}},
            }
        ],
    }
)
OWNER = Principal(workspace="acme", team=ROOM, user=ALICE, agent=HELPER)


async def ask(gateway, event, answer, sender=ALICE):
    gateway.provider.answer = answer
    agent = await gateway.store.get_agent("helper")
    await gateway.store.enqueue(
        agent,
        Invocation(event_id=event, room_id=ROOM, sender=sender, prompt="How warm?"),
    )
    await gateway.worker.execute(await gateway.store.claim())


def calls(tool_id, city="Olinda"):
    """The model calls the tool once, then repeats what it got back."""

    async def answer(agent, prompt):
        request = json.loads(prompt) if prompt.startswith("{") else {}
        if "tool_history" in request:
            return Completion(text=json.dumps(request["tool_history"][-1]["result"]))
        call = {"tool": "execute_tool", "id": tool_id, "arguments": {"city": city}}
        return Completion(text=json.dumps(call))

    return answer


async def test_each_call_from_the_room_needs_its_own_approval(gateway):
    await gateway.configure()
    tool_id = await gateway.publish(WEATHER)
    assert gateway.service.requests == []  # Tests ran on recorded responses.

    await ask(gateway, "$one", calls(tool_id))
    assert "approval required" in gateway.matrix.answers[-1]["body"]
    assert gateway.service.requests == []
    (request,) = await pending(gateway)
    assert (request["risk"], request["permissions"]) == ("high", [HOST])
    assert request["parameters"] == {"city": "Olinda"}
    (shown,) = gateway.matrix.requests
    assert (shown["id"], shown["status"], shown["tool"], shown["requester"]) == (
        request["id"],
        "pending",
        "weather",
        ALICE,
    )
    assert "Olinda" not in json.dumps(
        [body for _, _, body in gateway.matrix.sent if "approval" in str(body.keys())]
    )

    await decide(gateway, request["id"])
    assert gateway.matrix.requests[-1]["status"] == "approved"
    replaced = gateway.matrix.sent[-1][2]["m.relates_to"]
    assert replaced == {"rel_type": "m.replace", "event_id": "$sent1"}

    # Someone else's request does not use it, and is not told about it.
    await ask(gateway, "$bob", calls(tool_id), sender=BOB)
    assert "approved_calls" not in gateway.provider.calls[-1][1]
    assert gateway.service.requests == []

    await ask(gateway, "$two", calls(tool_id))
    allowed = json.loads(gateway.provider.calls[-2][1])["approved_calls"]
    assert allowed == [{"id": tool_id, "arguments": {"city": "Olinda"}}]
    assert '{"output": 31}' in gateway.matrix.answers[-1]["body"]
    (sent,) = gateway.service.requests
    assert str(sent.url) == f"{HOST}/v1?city=Olinda"
    assert "authorization" not in sent.headers and "cookie" not in sent.headers

    await ask(gateway, "$three", calls(tool_id))
    assert "approval required" in gateway.matrix.answers[-1]["body"]
    assert len(gateway.service.requests) == 1
    entries = (
        await gateway.http.get("/v1/workspace/audit", headers=session("admin"))
    ).json()
    runs = [(e["outcome"], e["actor"]) for e in entries if e["action"] == "tool.run"]
    assert runs == [("ok", ALICE), ("started", ALICE)]


async def test_mcp_cannot_waive_the_approval_of_a_network_call(gateway):
    await gateway.configure(mcp={"enabled": True, "approval": "none"})
    name = f"weather-v1-{(await gateway.publish(WEATHER))[:16]}"
    (tool,) = await gateway.tools()
    assert tool["annotations"]["openWorldHint"] is True
    assert "approval required" in text(await gateway.call(name, {"city": "Olinda"}))
    (request,) = await pending(gateway)
    await decide(gateway, request["id"], "deny")
    assert gateway.matrix.requests[-1]["status"] == "denied"
    assert "denied" in text(await gateway.call(name, {"city": "Olinda"}))
    assert gateway.service.requests == []


async def test_only_a_reviewed_version_on_a_listed_host_runs(gateway):
    await gateway.configure()
    engine = gateway.engine
    elsewhere = WEATHER.model_copy(update={"permissions": ("https://evil.example",)})
    with pytest.raises(ValueError, match="does not allow"):
        await engine.create(OWNER, elsewhere)

    tool_id = (await engine.create(OWNER, WEATHER))["id"]
    await ask(gateway, "$one", calls(tool_id))
    assert "publish it first" in gateway.matrix.answers[-1]["body"]
    assert await pending(gateway) == []

    # A revision is private again, even for a tool that was approved.
    await engine.request_publication(OWNER, tool_id, "team", AutonomousTools())
    await engine.approve("acme", tool_id, 1, "team")
    await engine.update(OWNER, tool_id, 1, WEATHER, "Same")
    await ask(gateway, "$two", calls(tool_id))
    assert "publish it first" in gateway.matrix.answers[-1]["body"]

    # The operator takes the host off the list.
    engine.network.permissions = frozenset()
    with pytest.raises(ToolUnavailable):
        await engine.run(await engine.registry.get(tool_id), 1, {"city": "Olinda"})
    assert gateway.service.requests == []


async def test_encrypted_rooms_get_no_network(gateway):
    await gateway.configure()
    tool_id = await gateway.publish(WEATHER)
    answer = calls(tool_id)

    async def encrypted_meanwhile(agent, prompt):
        gateway.matrix.encrypted.add(ROOM)
        return await answer(agent, prompt)

    await ask(gateway, "$one", encrypted_meanwhile)
    assert await pending(gateway) == []
    assert gateway.matrix.requests == []


async def test_a_clear_request_in_an_encrypted_room_gets_no_network(gateway):
    # An agent that serves encrypted rooms still accepts this request; its tools do not.
    agent = await gateway.configure(encryption={"enabled": True})
    tool_id = await gateway.publish(WEATHER)
    gateway.matrix.encrypted.add(ROOM)
    job = {"room_id": ROOM, "sender": ALICE, "event_id": "$one"}

    async def authorized():
        return True

    run = Run("1", "1", ("helper",), job, Budget())
    host = await gateway.worker.host(agent, run, authorized)
    with pytest.raises(ValueError, match="not available here"):
        await gateway.engine.execute(
            OWNER, tool_id, {"city": "Olinda"}, invoke=host.invoke
        )
    assert await pending(gateway) == []


async def test_a_notice_that_cannot_be_posted_does_not_lose_the_request(gateway):
    await gateway.configure(mcp={"enabled": True})
    name = f"double-v1-{(await gateway.publish())[:16]}"
    gateway.matrix.fail_sends = 1
    assert "approval required" in text(await gateway.call(name, {"value": 4}))
    (request,) = await pending(gateway)
    assert (await decide(gateway, request["id"])).status_code == 200
    assert gateway.matrix.requests == []
    result = (await gateway.call(name, {"value": 4}))["result"]
    assert result["structuredContent"] == {"result": 8}


@pytest.mark.parametrize(
    "url",
    [
        "http://api.example.org/",
        "https://api.example.org:8443/",
        "https://user:pw@api.example.org/",
        "https://api.example.org@evil.example/",
        "https://evil.example/?https://api.example.org",
        "https://api.example.org.evil.example/",
        "https://127.0.0.1/",
        "https://api.example.org/#x",
        "https://other.example.org/",
        "file:///etc/passwd",
        "https://api.example.org/" + "a" * 3000,
    ],
)
async def test_addresses_outside_the_permission_are_not_requested(url):
    seen = []
    transport = httpx.MockTransport(lambda request: seen.append(request))
    async with httpx.AsyncClient(transport=transport) as http:
        hosts = parse_hosts("api.example.org, other.example.org")
        fetch = Network(http, hosts).reader([HOST])
        with pytest.raises(SandboxError):
            await fetch(url)
    assert seen == []


@pytest.mark.parametrize(
    "raw",
    ["*.example.org", "127.0.0.1", "localhost", "https://a.example", "[::1]", "a.b/c"],
)
async def test_only_exact_names_can_be_listed(raw):
    with pytest.raises(ValueError):
        parse_hosts(raw)


@pytest.mark.parametrize(
    ("response", "reason"),
    [
        (httpx.Response(302, headers={"Location": "https://evil.example"}), "302"),
        (httpx.Response(200, text="<html>"), "not JSON"),
        (httpx.Response(200, content=b"1" * (MAX_RESPONSE_BYTES + 1)), "too large"),
    ],
)
async def test_unusable_responses_end_the_run(response, reason):
    transport = httpx.MockTransport(lambda _: response)
    async with httpx.AsyncClient(transport=transport) as http:
        fetch = Network(http, parse_hosts("api.example.org")).reader([HOST])
        with pytest.raises(SandboxError, match=reason):
            await MontySandbox().run(f'fetch_json("{HOST}/x")', {}, fetch)


async def test_a_run_reads_a_few_addresses_and_only_with_permission():
    seen = []

    async def fetch(url):
        seen.append(url)
        await asyncio.sleep(0)
        return len(seen)

    source = 'sum([fetch_json("u") for _ in range(arguments["n"])])'
    assert await MontySandbox().run(source, {"n": 4}, fetch) == 10
    with pytest.raises(SandboxError):
        await MontySandbox().run(source, {"n": 5}, fetch)
    seen.clear()
    with pytest.raises(SandboxError):
        await MontySandbox().run(source, {"n": 1})
    assert seen == []


async def test_the_client_keeps_no_cookies():
    async with network_client() as http:
        request = http.build_request("GET", HOST)
        http.cookies.extract_cookies(
            httpx.Response(200, headers={"Set-Cookie": "a=b"}, request=request)
        )
        assert not list(http.cookies.jar)
        assert http.follow_redirects is False
