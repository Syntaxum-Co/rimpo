import asyncio

import pytest
from conftest import ALICE, BOB, DOUBLE, HELPER, MCP_PATH, OTHER_ROOM, ROOM

from rimpo_gateway.autonomous_tools import Principal

pytestmark = pytest.mark.asyncio

OWNER = Principal(workspace="acme", team=ROOM, user=ALICE, agent=HELPER)
ADD = DOUBLE.model_copy(update={"source": 'arguments["value"] + arguments["value"]'})


async def test_lists_and_runs_only_the_approved_pinned_version(gateway):
    await gateway.configure()
    private = await gateway.engine.create(
        OWNER, DOUBLE.model_copy(update={"name": "unreviewed"})
    )
    tool_id = await gateway.publish()
    # The owner keeps working on a private revision that nobody has approved.
    await gateway.engine.update(OWNER, tool_id, 1, ADD, "Use addition")

    for user in ("alice", "bob"):
        (tool,) = await gateway.tools(user=user)
        assert tool["name"] == f"double-v1-{tool_id[:16]}"
        assert tool["inputSchema"]["type"] == "object"
        result = (await gateway.call(tool["name"], {"value": 4}, user=user))["result"]
        assert result["structuredContent"] == {"result": 8}
        for name in (
            f"double-v2-{tool_id[:16]}",
            f"other-v1-{tool_id[:16]}",
            f"unreviewed-v1-{private['id'][:16]}",
            tool_id,
            "../../etc/passwd",
        ):
            response = await gateway.call(name, {"value": 4}, user=user)
            assert response["error"]["message"] == "tool unavailable"

    # Approving the next version retires the name that pinned the previous one.
    from rimpo_gateway.autonomous_tools import AutonomousTools

    await gateway.engine.request_publication(OWNER, tool_id, "team", AutonomousTools())
    await gateway.engine.approve(
        "acme", tool_id, 2, "team", allowed_users=frozenset({BOB})
    )
    stale = await gateway.call(f"double-v1-{tool_id[:16]}", {"value": 4})
    assert stale["error"]["message"] == "tool unavailable"
    assert [tool["name"] for tool in await gateway.tools()] == [
        f"double-v2-{tool_id[:16]}"
    ]


async def test_access_is_denied_by_default_and_rechecked_on_every_call(gateway):
    tool_id = await gateway.publish()
    name = f"double-v1-{tool_id[:16]}"

    async def denied(**options):
        listing = (await gateway.rpc("tools/list", **options)).json()
        call = await gateway.call(name, {"value": 1}, **options)
        assert listing["error"]["message"] == "access denied"
        assert call["error"]["message"] == "access denied"

    await denied()  # The agent does not exist.
    await gateway.configure(mcp={})
    await denied()  # MCP is off unless the administrator turns it on.
    await gateway.configure(enabled=False)
    await denied()

    agent = await gateway.configure()
    assert (await gateway.call(name, {"value": 1}))["result"]["isError"] is False
    await denied(user="carol")  # Signed in, but not an allowed sender.
    await denied(user="helper")  # Agent accounts cannot call tools.
    await denied(path=MCP_PATH.replace(ROOM, "!unknown:test"))

    # The same client loses access as soon as any condition changes.
    gateway.matrix.members[ROOM].remove(BOB)
    await denied()
    gateway.matrix.members[ROOM].add(BOB)
    gateway.matrix.members[ROOM].remove(HELPER)
    await denied()
    gateway.matrix.members[ROOM].add(HELPER)
    gateway.matrix.encrypted.add(ROOM)
    await denied()
    gateway.matrix.encrypted.clear()
    policy = agent.rooms[ROOM].model_copy(update={"allowed_senders": {ALICE}})
    await gateway.store.save_agent(
        agent.model_copy(update={"rooms": {**agent.rooms, ROOM: policy}})
    )
    await denied()
    assert (await gateway.engine.registry.metrics(tool_id, 1))["executions"] == 1


async def test_tool_scope_and_revocation(gateway):
    await gateway.configure()
    tool_id = await gateway.publish()
    name = f"double-v1-{tool_id[:16]}"
    sales = MCP_PATH.replace(ROOM, OTHER_ROOM)
    # A team publication stays in the room it was approved for, even for its owner.
    for user in ("alice", "bob"):
        assert await gateway.tools(path=sales, user=user) == []
        response = await gateway.call(name, {"value": 1}, path=sales, user=user)
        assert response["error"]["message"] == "tool unavailable"

    tool = await gateway.engine.registry.get(tool_id)
    await gateway.engine.change(tool, published=None)
    assert await gateway.tools() == []
    revoked = await gateway.call(name, {"value": 1})
    assert revoked["error"]["message"] == "tool unavailable"


async def test_calls_consume_the_daily_quota_atomically(gateway):
    await gateway.configure(daily_request_limit=3)
    tool_id = await gateway.publish()
    name = f"double-v1-{tool_id[:16]}"
    # Listing and rejected arguments are free; only a run is counted.
    await gateway.tools()
    invalid = await gateway.call(name, {"value": "four"})
    assert "do not match" in invalid["result"]["content"][0]["text"]

    results = await asyncio.gather(
        *(gateway.call(name, {"value": index}) for index in range(8))
    )
    assert sum(not item["result"]["isError"] for item in results) == 3
    assert all(
        item["result"]["content"][0]["text"] == "daily request limit reached"
        for item in results
        if item["result"]["isError"]
    )
    assert (await gateway.engine.registry.metrics(tool_id, 1))["executions"] == 3


async def test_tools_that_declare_capabilities_are_refused(gateway):
    await gateway.configure()
    tool_id = await gateway.publish()
    tool = await gateway.engine.registry.get(tool_id)
    version = tool.version(1).model_copy(
        update={"permissions": ("https://other.example",)}
    )
    await gateway.engine.change(tool, versions=(version,))
    result = await gateway.call(f"double-v1-{tool_id[:16]}", {"value": 1})
    assert result["result"]["isError"] is True
    assert (await gateway.engine.registry.metrics(tool_id, 1))["executions"] == 0


async def test_transport_requires_a_matrix_session_and_a_known_origin(gateway):
    await gateway.configure()
    gateway.matrix.revoked.add("@mallory:test")
    assert (await gateway.rpc("tools/list", user="mallory")).status_code == 401
    assert (await gateway.http.post(MCP_PATH, json={})).status_code == 401
    foreign = await gateway.rpc("tools/list", Origin="https://evil.example")
    assert foreign.status_code == 403
    known = await gateway.rpc("tools/list", Origin="https://tauri.localhost")
    assert known.status_code == 200
    assert (await gateway.http.get(MCP_PATH)).status_code == 405
    big = await gateway.rpc("tools/call", {"name": "x" * 70000, "arguments": {}})
    assert big.status_code == 413
    deep = '{"a":' * 5000 + "1" + "}" * 5000
    nested = await gateway.http.post(
        MCP_PATH,
        headers={
            "Authorization": "Bearer bob",
            "Accept": "application/json, text/event-stream",
            "Content-Type": "application/json",
            "MCP-Protocol-Version": "2025-06-18",
        },
        content='{"jsonrpc":"2.0","id":1,"method":"tools/call","params":'
        f'{{"name":"x","arguments":{deep}}}}}',
    )
    assert "result" not in nested.text
    # The service still answers afterwards.
    assert await gateway.tools() == []


async def test_listing_pages_through_every_tool(gateway, monkeypatch):
    monkeypatch.setattr("rimpo_gateway.mcp_server.PAGE_SIZE", 2)
    await gateway.configure()
    for name in ("one", "two", "three"):
        await gateway.publish(DOUBLE.model_copy(update={"name": name}))
    seen, cursor = set(), None
    for _ in range(3):
        params = {"cursor": cursor} if cursor else {}
        result = (await gateway.rpc("tools/list", params)).json()["result"]
        seen |= {tool["title"] for tool in result["tools"]}
        if not (cursor := result.get("nextCursor")):
            break
    assert seen == {"one", "two", "three"}
    bad = (await gateway.rpc("tools/list", {"cursor": "$ne"})).json()
    assert bad["error"]["message"] == "invalid cursor"
