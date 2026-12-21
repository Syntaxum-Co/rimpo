"""The official MCP client over HTTP, with real Matrix, MongoDB and Redis services."""

import asyncio
import os
from datetime import UTC, datetime
from urllib.parse import quote, urlsplit
from uuid import uuid4

import httpx
import httpx2
import pytest
import uvicorn
from mcp.client import Client
from mcp.client.streamable_http import streamable_http_client
from mcp.shared.exceptions import MCPError
from pymongo import AsyncMongoClient
from redis.asyncio import Redis
from test_integration import login, pytestmark  # noqa: F401

from rimpo_gateway.app import app
from rimpo_gateway.autonomous_tools import AutonomousTools, Draft, Principal
from rimpo_gateway.integrations import Matrix

OPERATOR = {"Authorization": "Bearer operator-token-with-at-least-32-characters"}


@pytest.mark.asyncio
async def test_mcp_client_against_real_services(tmp_path, monkeypatch):
    base_url = os.environ["GATEWAY_TEST_MATRIX"]
    password = os.environ["GATEWAY_TEST_PASSWORD"]
    name = f"rimpo_test_{uuid4().hex}"
    mongo_uri = os.environ["GATEWAY_TEST_MONGODB_URI"]
    (tmp_path / "admin").write_text(OPERATOR["Authorization"].removeprefix("Bearer "))
    for key, value in {
        "GATEWAY_ADMIN_TOKEN_FILE": str(tmp_path / "admin"),
        "OPENROUTER_API_KEY_FILE": str(tmp_path / "provider"),
        "MATRIX_TOKEN_DIR": str(tmp_path),
        "MATRIX_HOMESERVER": base_url,
        "MONGODB_URI": urlsplit(mongo_uri)._replace(path=f"/{name}").geturl(),
        "REDIS_URL": os.environ["GATEWAY_TEST_REDIS_URL"],
        "RIMPO_REDIS_PREFIX": name,
        "RIMPO_MATRIX_ADMINS": "@alice:" + urlsplit(base_url).netloc,
    }.items():
        monkeypatch.setenv(key, value)
    (tmp_path / "provider").write_text("unused-test-key")

    server = uvicorn.Server(
        uvicorn.Config(app, host="127.0.0.1", port=0, log_level="warning")
    )
    serving = asyncio.create_task(server.serve())
    try:
        async with asyncio.timeout(20):
            while not server.started:
                await asyncio.sleep(0.05)
        gateway = "http://127.0.0.1:%d" % server.servers[0].sockets[0].getsockname()[1]
        async with httpx.AsyncClient() as http:
            alice = await login(http, base_url, "alice", password)
            bob = await login(http, base_url, "bob", password)
            (tmp_path / "helper.token").write_text(bob["access_token"])
            sender = Matrix(http, base_url, alice["access_token"])
            receiver = Matrix(http, base_url, bob["access_token"])
            created = await sender.request(
                "POST",
                "/createRoom",
                json={"preset": "private_chat", "invite": [bob["user_id"]]},
            )
            room = created.raise_for_status().json()["room_id"]
            (
                await receiver.request("POST", f"/join/{room}", json={})
            ).raise_for_status()

            configuration = {
                "id": "helper",
                "matrix_user_id": bob["user_id"],
                "name": "Helper",
                "system_prompt": "Help.",
                "model": "test/model",
                "enabled": True,
                "daily_request_limit": 2,
                "mcp": {"enabled": True},
                "rooms": {
                    room: {
                        "share_with_provider": "openrouter",
                        "allowed_senders": [alice["user_id"]],
                    }
                },
            }
            saved = await http.put(
                f"{gateway}/v1/agents/helper", headers=OPERATOR, json=configuration
            )
            assert saved.status_code == 200, saved.text
            engine = app.state.mcp.engine
            owner = Principal(
                workspace="default",
                team=room,
                user=alice["user_id"],
                agent=bob["user_id"],
            )
            draft = Draft.model_validate(
                {
                    "name": "double",
                    "description": "Double an integer",
                    "source": 'arguments["value"] * 2',
                    "cases": [{"arguments": {"value": 3}, "expected": 6}],
                }
            )
            tool = await engine.create(owner, draft)
            await engine.request_publication(
                owner, tool["id"], "team", AutonomousTools()
            )

            endpoint = (
                f"{gateway}/v1/workspace/agents/helper/rooms/{quote(room, safe='')}/mcp"
            )
            async with (
                httpx2.AsyncClient(
                    headers={"Authorization": f"Bearer {alice['access_token']}"}
                ) as session,
                Client(streamable_http_client(endpoint, http_client=session)) as client,
            ):
                assert (await client.list_tools()).tools == []
                approved = await http.post(
                    f"{gateway}/v1/tools/{tool['id']}/approve",
                    headers=OPERATOR,
                    json={"version": 1, "scope": "team"},
                )
                assert approved.status_code == 200, approved.text
                (listed,) = (await client.list_tools()).tools
                waiting = await client.call_tool(listed.name, {"value": 21})
                assert waiting.is_error
                (request,) = (
                    await http.get(f"{gateway}/v1/approvals", headers=OPERATOR)
                ).json()
                assert request["requester"] == alice["user_id"]
                assert request["parameters"] == {"value": 21}
                decision = f"{gateway}/v1/workspace/approvals/{request['id']}/decision"
                own = await http.post(
                    decision,
                    headers={"Authorization": f"Bearer {alice['access_token']}"},
                    json={"decision": "approve"},
                )
                assert own.status_code == 403
                decided = await http.post(
                    decision.replace("/workspace", ""),
                    headers=OPERATOR,
                    json={"decision": "approve"},
                )
                assert decided.json()["status"] == "approved"
                result = await client.call_tool(listed.name, {"value": 21})
                assert result.structured_content == {"result": 42}

                # Leaving the room ends access for a client that is still connected.
                (
                    await sender.request("POST", f"/rooms/{room}/leave", json={})
                ).raise_for_status()
                with pytest.raises(MCPError, match="access denied"):
                    await client.call_tool(listed.name, {"value": 21})
        async with Redis.from_url(os.environ["GATEWAY_TEST_REDIS_URL"]) as redis:
            key = f"{name}:requests:{datetime.now(UTC).date()}:{bob['user_id']}"
            assert await redis.getdel(key) == b"2"
    finally:
        server.should_exit = True
        await serving
        async with AsyncMongoClient(mongo_uri) as mongo:
            await mongo.drop_database(name)
