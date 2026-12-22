import asyncio
import json
import os
from datetime import UTC, datetime
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx
import pytest
from pymongo import AsyncMongoClient
from rimpo_gateway.autonomous_tools import (
    AutonomousToolEngine,
    AutonomousTools,
    Draft,
    Principal,
    SQLiteRegistry,
)
from rimpo_gateway.autonomous_tools.engine import Conflict, ToolUnavailable
from rimpo_gateway.autonomous_tools.loop import TurnResult, run_with_tools
from rimpo_gateway.autonomous_tools.sandbox import MontySandbox, SandboxError
from rimpo_gateway.integrations import OpenRouter
from rimpo_gateway.models import Agent, Completion
from rimpo_gateway.tool_storage import MongoToolRegistry
from rimpo_gateway.worker import Worker

pytestmark = pytest.mark.asyncio

OWNER = Principal(workspace="acme", team="operations", user="alice", agent="builder")
PEER = OWNER.model_copy(update={"agent": "reader"})
DRAFT = Draft.model_validate(
    {
        "name": "double",
        "description": "Double an integer",
        "source": 'arguments["value"] * 2',
        "cases": [{"arguments": {"value": 3}, "expected": 6}],
    }
)


async def test_registry_lifecycle(tmp_path):
    registry = SQLiteRegistry(tmp_path / "tools.sqlite")
    engine = AutonomousToolEngine(registry)
    info = await engine.create(OWNER, DRAFT)
    identifier = info["id"]
    assert info["input_schema"]["anyOf"][0]["required"] == ["value"]
    assert await engine.test(OWNER, identifier) == {"passed": True, "version": 1}
    assert await engine.create(OWNER, DRAFT) == info

    with pytest.raises(ToolUnavailable):
        await engine.execute(PEER, identifier, {"value": 4})
    await engine.request_publication(OWNER, identifier, "team", AutonomousTools())
    assert await engine.discover(PEER, "integer") == []
    with pytest.raises(ToolUnavailable):
        await engine.approve("other", identifier, 1, "team")
    with pytest.raises(ToolUnavailable):
        await engine.approve("acme", identifier, 1, "workspace")
    await engine.approve("acme", identifier, 1, "team")

    # A new process/session can open the same registry.
    reused = AutonomousToolEngine(SQLiteRegistry(registry.path))
    assert (await reused.discover(PEER, "integer"))[0]["id"] == identifier
    assert await reused.execute(PEER, identifier, {"value": 4}) == 8
    with pytest.raises(ValueError, match="schema"):
        await reused.execute(PEER, identifier, {"value": "four"})
    for field in ("workspace", "team", "user"):
        isolated = PEER.model_copy(update={field: "other"})
        assert await reused.discover(isolated) == []
        with pytest.raises(ToolUnavailable):
            await reused.execute(isolated, identifier, {"value": 4})

    broken = DRAFT.model_copy(update={"source": 'arguments["value"] * 3'})
    with pytest.raises(SandboxError, match="regression"):
        await engine.update(OWNER, identifier, 1, broken, "Break the contract")
    repaired = DRAFT.model_copy(
        update={"source": 'arguments["value"] + arguments["value"]'}
    )
    assert (await engine.update(OWNER, identifier, 1, repaired, "Use addition"))[
        "version"
    ] == 2
    assert (await reused.discover(PEER))[0]["version"] == 1
    with pytest.raises(Conflict):
        await engine.update(OWNER, identifier, 1, repaired, "Stale")
    assert (await engine.rollback(OWNER, identifier, 1))["version"] == 1
    assert (await registry.get(identifier)).version(2).source == repaired.source
    assert await registry.metrics(identifier, 1) == {
        "executions": 1,
        "success": 1,
        "failure": 0,
    }

    await engine.request_publication(OWNER, identifier, "workspace", AutonomousTools())
    await engine.approve("acme", identifier, 1, "workspace")
    assert (
        await reused.execute(
            PEER.model_copy(update={"team": "sales"}), identifier, {"value": 5}
        )
        == 10
    )


async def test_concurrent_creation_and_update(tmp_path):
    engine = AutonomousToolEngine(SQLiteRegistry(tmp_path / "tools.sqlite"))
    first, second = await asyncio.gather(
        engine.create(OWNER, DRAFT), engine.create(OWNER, DRAFT)
    )
    assert first == second
    results = await asyncio.gather(
        engine.update(OWNER, first["id"], 1, DRAFT, "First"),
        engine.update(OWNER, first["id"], 1, DRAFT, "Second"),
        return_exceptions=True,
    )
    assert sum(isinstance(result, Conflict) for result in results) == 1
    assert len((await engine.registry.get(first["id"])).versions) == 2


@pytest.mark.parametrize(
    "source",
    [
        'open("/etc/passwd").read()',
        'from pathlib import Path\nPath("/var/run/docker.sock").exists()',
        'import os\nos.environ["RIMPO_TEST_SECRET"]',
        "import socket\nsocket.socket()",
        'import subprocess\nsubprocess.run(["true"])',
        "while True:\n    pass",
        '"x" * 100000000',
        '"x" * 9000',
        'print("x" * 9000)\n1',
    ],
)
async def test_sandbox_rejects_host_access_and_excess_resources(source, monkeypatch):
    monkeypatch.setenv("RIMPO_TEST_SECRET", "must-not-be-visible")
    async with asyncio.timeout(5):
        with pytest.raises(SandboxError):
            await MontySandbox().run(source, {})


async def test_provider_loop_composes_tools_and_records_usage(tmp_path):
    engine = AutonomousToolEngine(SQLiteRegistry(tmp_path / "tools.sqlite"))
    calls = []

    async def complete(instructions, prompt):
        assert "search_tools" in instructions
        calls.append(prompt)
        match len(calls):
            case 1:
                payload = {"tool": "search_tools", "query": "double"}
            case 2:
                assert json.loads(prompt)["tool_history"][-1]["result"] == []
                payload = {
                    "tool": "create_tool",
                    "draft": DRAFT.model_dump(mode="json"),
                }
            case 3:
                result = json.loads(prompt)["tool_history"][-1]["result"]
                payload = {
                    "tool": "execute_tool",
                    "id": result["id"],
                    "arguments": {"value": 3},
                }
            case 4:
                history = json.loads(prompt)["tool_history"]
                payload = {
                    "tool": "execute_tool",
                    "id": history[1]["result"]["id"],
                    "arguments": {"value": history[-1]["result"]["output"]},
                }
            case _:
                assert json.loads(prompt)["tool_history"][-1]["result"]["output"] == 12
                return TurnResult(
                    text="Result: 12", prompt_tokens=10, completion_tokens=5
                )
        return TurnResult(
            text=json.dumps(payload), prompt_tokens=10, completion_tokens=5
        )

    permit = AsyncMock(return_value=True)
    observe = AsyncMock()
    audit = AsyncMock()
    result = await run_with_tools(
        engine,
        OWNER,
        AutonomousTools(),
        "Double 3 twice",
        complete,
        permit,
        permit,
        observe,
        audit,
    )
    assert result.text == "Result: 12"
    assert (result.prompt_tokens, result.completion_tokens) == (50, 25)
    assert observe.await_count == 5
    assert audit.await_count == 4


async def test_turn_and_repair_limits(tmp_path):
    engine = AutonomousToolEngine(SQLiteRegistry(tmp_path / "tools.sqlite"))
    version = await engine.create(OWNER, DRAFT)
    bad = DRAFT.model_copy(update={"source": "0"})
    response = TurnResult(
        text=json.dumps(
            {
                "tool": "update_tool",
                "id": version["id"],
                "expected_version": 1,
                "draft": bad.model_dump(mode="json"),
                "change": "Incorrect fix",
            }
        )
    )
    complete = AsyncMock(return_value=response)
    permit = AsyncMock(return_value=True)
    result = await run_with_tools(
        engine,
        OWNER,
        AutonomousTools(),
        "Fix",
        complete,
        permit,
        permit,
        AsyncMock(),
    )
    assert complete.await_count == 8
    assert "execution budget" in result.text
    assert "repair attempt limit reached" in complete.await_args.args[1]
    assert (await engine.registry.get(version["id"])).active == 1


@pytest.mark.parametrize("enabled", [False, {"enabled": False}, {"enabled": True}])
async def test_worker_preserves_single_turn_provider_and_matrix_contract(
    tmp_path, enabled
):
    agent = Agent(
        id="helper",
        matrix_user_id="@helper:test",
        name="Helper",
        model="demo",
        system_prompt="Summarize",
        enabled=True,
        autonomous_tools=enabled,
    )
    store = AsyncMock()
    store.get_agent.return_value = agent
    store.tool_registry = SQLiteRegistry(tmp_path / "tools.sqlite")
    matrix = AsyncMock()
    matrix.send.return_value = "$reply"
    requests = []

    def mock_provider(request):
        requests.append(json.loads(request.content))
        return httpx.Response(
            200,
            json={
                "choices": [{"message": {"content": "Summary"}}],
                "usage": {"prompt_tokens": 5, "completion_tokens": 2},
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(mock_provider)) as http:
        worker = Worker(
            store,
            None,
            http,
            "http://localhost",
            tmp_path,
            {"openrouter": OpenRouter(http, "key")},
        )
        worker.matrix = lambda _: matrix
        worker.authorized = AsyncMock(return_value=True)
        worker.reserve = AsyncMock(return_value=True)
        await worker.execute(
            {
                "_id": "job",
                "agent_id": agent.id,
                "created_at": datetime.now(UTC),
                "room_id": "!room:test",
                "sender": "@alice:test",
                "event_id": "$request",
                "prompt": "Summarize this",
            }
        )
    assert len(requests) == 1
    assert requests[0]["messages"][1]["content"] == "Summarize this"
    system = requests[0]["messages"][0]["content"]
    assert ("search_tools" in system) == (enabled == {"enabled": True})
    assert matrix.send.await_args_list[0].args[3]["body"].startswith("Summary\n")
    assert store.record_usage.await_args.args[3] == Completion(
        text="Summary",
        prompt_tokens=5,
        completion_tokens=2,
    ).model_dump(exclude={"text"})


async def test_admin_approval_is_authenticated_and_version_specific(
    tmp_path, monkeypatch
):
    from types import SimpleNamespace

    from rimpo_gateway.app import app
    from rimpo_gateway.models import RoomPolicy

    engine = AutonomousToolEngine(SQLiteRegistry(tmp_path / "tools.sqlite"))
    owner = Principal(
        workspace="acme", team="!ops:test", user="@alice:test", agent="@writer:test"
    )
    other = owner.model_copy(update={"agent": "@reader:test", "user": "@bob:test"})
    agent = Agent(
        id="writer",
        matrix_user_id="@writer:test",
        name="Writer",
        model="demo",
        system_prompt="Write tools",
        enabled=True,
        rooms={
            "!ops:test": RoomPolicy(
                share_with_provider="openrouter", allowed_senders={"@alice:test"}
            )
        },
    )
    store = SimpleNamespace(
        tool_registry=engine.registry,
        list_agents=AsyncMock(return_value=[agent]),
        audit=AsyncMock(),
    )
    monkeypatch.setattr(app.state, "store", store, raising=False)
    monkeypatch.setattr(
        app.state, "worker", SimpleNamespace(tool_workspace="acme"), raising=False
    )
    monkeypatch.setattr(app.state, "admin_token", "test-admin", raising=False)
    info = await engine.create(owner, DRAFT)
    await engine.request_publication(owner, info["id"], "team", agent.autonomous_tools)
    endpoint = f"/v1/tools/{info['id']}"
    headers = {"Authorization": "Bearer test-admin"}
    approval = {"version": 1, "scope": "team", "allowed_users": ["@bob:test"]}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as http:
        assert (await http.get(endpoint)).status_code == 401
        review = await http.get(endpoint, headers=headers)
        assert review.json()["versions"][0]["source"] == DRAFT.source
        invalid = await http.post(
            endpoint + "/approve", headers=headers, json={**approval, "version": 2}
        )
        assert invalid.status_code == 404
        assert await engine.discover(other) == []
        result = await http.post(endpoint + "/approve", headers=headers, json=approval)
        assert result.status_code == 200
        assert (await engine.discover(other))[0]["id"] == info["id"]
        assert await engine.execute(other, info["id"], {"value": 8}) == 16
        assert (
            await http.post(
                endpoint + "/rollback", headers=headers, json={"version": 1}
            )
        ).status_code == 200
        assert await engine.discover(other) == []


@pytest.mark.skipif(
    not os.environ.get("GATEWAY_TEST_MONGODB_URI"), reason="MongoDB URI is required"
)
async def test_mongo_registry_reopens_and_uses_atomic_cas():
    async with AsyncMongoClient(os.environ["GATEWAY_TEST_MONGODB_URI"]) as client:
        database = client[f"rimpo_tools_test_{uuid4().hex}"]
        try:
            registry = MongoToolRegistry(database)
            await registry.initialize()
            engine = AutonomousToolEngine(registry)
            info = await engine.create(OWNER, DRAFT)
            await engine.request_publication(
                OWNER, info["id"], "workspace", AutonomousTools()
            )
            await engine.approve("acme", info["id"], 1, "workspace")
            other = AutonomousToolEngine(MongoToolRegistry(database))
            assert await other.execute(PEER, info["id"], {"value": 2}) == 4
            initial = await registry.get(info["id"])
            await other.rollback(OWNER, info["id"], 1)
            assert not await registry.save(initial, initial.revision)
            assert (await registry.metrics(info["id"], 1))["success"] == 1
        finally:
            await client.drop_database(database.name)
