"""Run against disposable Matrix, MongoDB and Redis services. The LLM HTTP is mocked."""

import asyncio
import json
import os
from contextlib import suppress
from datetime import UTC, datetime
from urllib.parse import urlsplit
from uuid import uuid4

import httpx
import pytest
from pymongo import AsyncMongoClient
from redis.asyncio import Redis

from rimpo_gateway.integrations import REPORT_EVENT, Matrix, OpenRouter
from rimpo_gateway.models import Agent
from rimpo_gateway.storage import Store
from rimpo_gateway.worker import Worker

pytestmark = pytest.mark.skipif(
    not os.environ.get("GATEWAY_TEST_MONGODB_URI"),
    reason="disposable integration services not configured",
)


async def login(http, base_url, username, password):
    response = await http.post(
        f"{base_url}/_matrix/client/v3/login",
        json={
            "type": "m.login.password",
            "identifier": {"type": "m.id.user", "user": username},
            "password": password,
        },
    )
    return response.raise_for_status().json()


@pytest.mark.asyncio
async def test_gateway_processes_only_authorized_plaintext(tmp_path):
    run_id = uuid4().hex
    base_url = os.environ["GATEWAY_TEST_MATRIX"]
    model_calls = []
    script = None

    def complete(request):
        model_calls.append(request)
        content = "Integration response" if script is None else script(request)
        return httpx.Response(
            200,
            json={
                "choices": [{"message": {"content": content}}],
                "usage": {"prompt_tokens": 8, "completion_tokens": 4},
            },
        )

    async with (
        AsyncMongoClient(
            os.environ["GATEWAY_TEST_MONGODB_URI"], tz_aware=True
        ) as mongo,
        Redis.from_url(os.environ["GATEWAY_TEST_REDIS_URL"]) as redis,
        httpx.AsyncClient() as matrix_http,
        httpx.AsyncClient(transport=httpx.MockTransport(complete)) as provider_http,
    ):
        database = mongo[f"rimpo_test_{run_id}"]
        store = Store(database)
        alice = await login(
            matrix_http, base_url, "alice", os.environ["GATEWAY_TEST_PASSWORD"]
        )
        bob = await login(
            matrix_http, base_url, "bob", os.environ["GATEWAY_TEST_PASSWORD"]
        )
        sender = Matrix(matrix_http, base_url, alice["access_token"])
        receiver = Matrix(matrix_http, base_url, bob["access_token"])
        (tmp_path / "helper.token").write_text(bob["access_token"], encoding="utf-8")
        rooms = []
        for encrypted in (False, True):
            payload = {"preset": "private_chat", "invite": [bob["user_id"]]}
            if encrypted:
                payload["initial_state"] = [
                    {
                        "type": "m.room.encryption",
                        "state_key": "",
                        "content": {"algorithm": "m.megolm.v1.aes-sha2"},
                    }
                ]
            room = (
                (await sender.request("POST", "/createRoom", json=payload))
                .raise_for_status()
                .json()["room_id"]
            )
            (
                await receiver.request("POST", f"/join/{room}", json={})
            ).raise_for_status()
            rooms.append(room)
        agent = Agent(
            id="helper",
            matrix_user_id=bob["user_id"],
            name="Helper",
            system_prompt="Help with notes.",
            model="test/model",
            enabled=True,
            daily_request_limit=1,
            rooms={
                room: {
                    "share_with_openrouter": True,
                    "allowed_senders": [alice["user_id"]],
                }
                for room in rooms
            },
        )
        worker = Worker(
            store,
            redis,
            matrix_http,
            base_url,
            tmp_path,
            {"openrouter": OpenRouter(provider_http, "test-key")},
        )
        rate_key = f"rimpo:requests:{datetime.now(UTC).date()}:{bob['user_id']}"
        task = None
        try:
            await store.initialize()
            await store.save_agent(agent)
            await redis.delete(rate_key)
            task = asyncio.create_task(worker.run())
            async with asyncio.timeout(15):
                while not (cursor := await store.get_cursor(agent.id)):
                    await asyncio.sleep(0.1)
            for index, room in enumerate(rooms):
                await sender.send(
                    room,
                    "m.room.message",
                    f"{run_id}-{index}",
                    {
                        "msgtype": "m.text",
                        "body": "!agent helper --openrouter Good morning",
                    },
                )

            async with asyncio.timeout(15):
                while not any(
                    row["status"] == "completed"
                    for row in await store.history(agent.id)
                ):
                    await asyncio.sleep(0.1)

            await sender.send(
                rooms[0],
                "m.room.message",
                f"{run_id}-limit",
                {
                    "msgtype": "m.text",
                    "body": "!agent helper --openrouter Over the limit",
                },
            )
            async with asyncio.timeout(15):
                while not any(
                    row["status"] == "rate_limited"
                    for row in await store.history(agent.id)
                ):
                    await asyncio.sleep(0.1)

            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
            task = None

            # Replay the same sync range, as would happen after a cursor write failure.
            await store.set_cursor(agent.id, cursor)
            await worker.sync_agent(agent, {bob["user_id"]})
            assert await store.claim() is None
            assert len(model_calls) == 1
            history = await store.history(agent.id)
            assert [row["status"] for row in history] == ["rate_limited", "completed"]
            assert all(
                row["room_id"] == rooms[0] and "prompt" not in row for row in history
            )
            response = await sender.request(
                "GET", f"/rooms/{rooms[0]}/messages?dir=b&limit=15"
            )
            events = response.raise_for_status().json()["chunk"]
            report = next(event for event in events if event["type"] == REPORT_EVENT)
            fallback = next(
                event
                for event in events
                if event["event_id"] == history[1]["result_event_id"]
            )
            assert report["sender"] == fallback["sender"] == bob["user_id"]
            assert report["content"]["m.relates_to"]["event_id"] == fallback["event_id"]
            assert fallback["content"]["body"].startswith("Integration response")

            # Use the real queue and Matrix authorization for a multi-turn tool run.
            def create_and_execute(request):
                prompt = json.loads(request.content)["messages"][-1]["content"]
                if prompt == "Double five":
                    return json.dumps(
                        {
                            "tool": "create_tool",
                            "draft": {
                                "name": "double_integer",
                                "description": "Double an integer",
                                "source": 'arguments["value"] * 2',
                                "cases": [{"arguments": {"value": 5}, "expected": 10}],
                            },
                        }
                    )
                last = json.loads(prompt)["tool_history"][-1]
                if last["tool"] == "create_tool":
                    return json.dumps(
                        {
                            "tool": "execute_tool",
                            "id": last["result"]["id"],
                            "arguments": {"value": 5},
                        }
                    )
                assert last["result"] == {"output": 10}
                return "Tool result: 10"

            script = create_and_execute
            agent = agent.model_copy(update={"daily_request_limit": 10})
            await store.save_agent(agent)
            await redis.delete(rate_key)
            await sender.send(
                rooms[0],
                "m.room.message",
                f"{run_id}-tool",
                {"msgtype": "m.text", "body": "!agent helper --openrouter Double five"},
            )
            async with asyncio.timeout(15):
                while True:
                    await worker.sync_agent(agent, {bob["user_id"]})
                    job = await store.claim()
                    if job is not None:
                        break
                    await asyncio.sleep(0.1)
            await worker.execute(job)
            result = (await store.history(agent.id))[0]
            assert result["status"] == "completed"
            assert result["usage"]["completion_tokens"] == 12
            assert [call["action"] for call in result["tool_calls"]] == [
                "create_tool",
                "execute_tool",
            ]
            tool_id = result["tool_calls"][0]["tool_id"]
            assert (await store.tool_registry.metrics(tool_id, 1))["success"] == 1
            delivery = await sender.request(
                "GET",
                f"/rooms/{rooms[0]}/event/{result['result_event_id']}",
            )
            assert (
                delivery.raise_for_status()
                .json()["content"]["body"]
                .startswith("Tool result: 10")
            )
        finally:
            if task:
                task.cancel()
                with suppress(asyncio.CancelledError):
                    await task
            await redis.delete(rate_key)
            await mongo.drop_database(database.name)


@pytest.mark.asyncio
async def test_admin_service_starts_and_verifies_matrix_identity(tmp_path, monkeypatch):
    from pymongo.uri_parser import parse_uri

    from rimpo_gateway.app import app

    base_url = os.environ["GATEWAY_TEST_MATRIX"]
    database = f"rimpo_test_{uuid4().hex}"
    mongo_uri = os.environ["GATEWAY_TEST_MONGODB_URI"]
    database_uri = urlsplit(mongo_uri)._replace(path=f"/{database}").geturl()
    assert parse_uri(mongo_uri)["database"] is None

    for file_name, value in (
        ("admin", "test-secret-with-more-than-32-characters"),
        ("provider", "unused-test-key"),
    ):
        (tmp_path / file_name).write_text(value, encoding="utf-8")
    monkeypatch.setenv("GATEWAY_ADMIN_TOKEN_FILE", str(tmp_path / "admin"))
    monkeypatch.setenv("OPENROUTER_API_KEY_FILE", str(tmp_path / "provider"))
    monkeypatch.setenv("MATRIX_TOKEN_DIR", str(tmp_path))
    monkeypatch.setenv("MATRIX_HOMESERVER", base_url)
    monkeypatch.setenv("MONGODB_URI", database_uri)
    monkeypatch.setenv("REDIS_URL", os.environ["GATEWAY_TEST_REDIS_URL"])

    async with httpx.AsyncClient() as matrix_http:
        credentials = await login(
            matrix_http, base_url, "bob", os.environ["GATEWAY_TEST_PASSWORD"]
        )
    (tmp_path / "helper.token").write_text(
        credentials["access_token"], encoding="utf-8"
    )

    monkeypatch.setenv("RIMPO_MATRIX_ADMINS", credentials["user_id"])

    configuration = {
        "id": "helper",
        "matrix_user_id": credentials["user_id"],
        "name": "Helper",
        "system_prompt": "Help with notes.",
        "model": "test/model",
        "enabled": True,
    }
    try:
        async with (
            app.router.lifespan_context(app),
            httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://test"
            ) as admin,
        ):
            assert (await admin.get("/health")).status_code == 200
            admin.headers["Authorization"] = (
                "Bearer test-secret-with-more-than-32-characters"
            )
            mismatch = await admin.put(
                "/v1/agents/helper",
                json={**configuration, "matrix_user_id": "@other:example.org"},
            )
            assert mismatch.status_code == 422
            saved = await admin.put("/v1/agents/helper", json=configuration)
            assert saved.status_code == 200
            listed = await admin.get("/v1/agents")
            assert listed.json() == [saved.json()]
            assert credentials["access_token"] not in listed.text
            workspace = await admin.get(
                "/v1/workspace/agents",
                headers={"Authorization": "Bearer " + credentials["access_token"]},
            )
            assert workspace.status_code == 200
            assert workspace.json() == listed.json()
    finally:
        async with AsyncMongoClient(mongo_uri) as mongo:
            await mongo.drop_database(database)
