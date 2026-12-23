"""A Gateway on real MongoDB and Redis, with a fake homeserver the test controls."""

import asyncio
import json
import os
from urllib.parse import unquote
from uuid import uuid4

import httpx
import pytest
import pytest_asyncio
from pymongo import AsyncMongoClient
from redis.asyncio import Redis

from rimpo_gateway.app import app
from rimpo_gateway.autonomous_tools import AutonomousTools, Draft, Principal
from rimpo_gateway.autonomous_tools.network import Network, parse_hosts
from rimpo_gateway.integrations import APPROVAL_KEY, STEPS_KEY
from rimpo_gateway.mcp_server import McpTools
from rimpo_gateway.models import Agent
from rimpo_gateway.storage import Store
from rimpo_gateway.worker import Worker

ROOM = "!ops:test"
OTHER_ROOM = "!sales:test"
ALICE = "@alice:test"
BOB = "@bob:test"
CAROL = "@carol:test"
HELPER = "@helper:test"
ADMIN = "@admin:test"
OPERATOR_TOKEN = "operator-token-with-at-least-32-characters"
MCP_PATH = f"/v1/workspace/agents/helper/rooms/{ROOM}/mcp"

DOUBLE = Draft.model_validate(
    {
        "name": "double",
        "description": "Double an integer",
        "source": 'arguments["value"] * 2',
        "cases": [{"arguments": {"value": 3}, "expected": 6}],
    }
)


class FakeMatrix:
    """Tokens are the localpart of the user they belong to."""

    def __init__(self):
        self.members = {
            room: {ALICE, BOB, HELPER, "@peer:test"} for room in (ROOM, OTHER_ROOM)
        }
        self.encrypted = set()
        self.names = {}
        # Events an account can't see, as (user, event ID).
        self.hidden = set()
        self.revoked = set()
        self.sent = []
        # What was sent, as the homeserver gives it back, by event ID.
        self.events = {}
        # Uploaded files by address, with their type.
        self.media = {}
        # Events by room for the next sync.
        self.timeline = {}
        self.fail_sends = 0
        self.on_failure = lambda: None

    @property
    def answers(self):
        """The text messages sent, without the lists of steps that come before them."""
        return [
            body
            for _, _, body in self.sent
            if "body" in body and STEPS_KEY not in body and APPROVAL_KEY not in body
        ]

    @property
    def steps(self):
        return [body[STEPS_KEY] for _, _, body in self.sent if STEPS_KEY in body]

    @property
    def requests(self):
        """The requests for approval, in order; an edit counts as its new content."""
        return [
            body.get("m.new_content", body)[APPROVAL_KEY]
            for _, _, body in self.sent
            if APPROVAL_KEY in body
        ]

    def __call__(self, request):
        user = f"@{request.headers['Authorization'].removeprefix('Bearer ')}:test"
        path = unquote(request.url.path).removeprefix("/_matrix/client/v3")
        if user in self.revoked:
            return httpx.Response(401, json={"errcode": "M_UNKNOWN_TOKEN"})
        if path == "/account/whoami":
            return httpx.Response(200, json={"user_id": user})
        if path == "/sync":
            timeline, self.timeline = self.timeline, {}
            join = {
                room: {"timeline": {"events": events}}
                for room, events in timeline.items()
            }
            return httpx.Response(
                200, json={"next_batch": "s", "rooms": {"join": join}}
            )
        if "/download/" in path:
            data = self.media.get(f"mxc://{path.split('/download/')[1]}")
            if data is None:
                return httpx.Response(404, json={"errcode": "M_NOT_FOUND"})
            return httpx.Response(200, content=data[0])
        if path == "/_matrix/media/v3/upload":
            uri = f"mxc://test/up{len(self.media)}"
            self.media[uri] = (request.content, request.headers["Content-Type"])
            return httpx.Response(200, json={"content_uri": uri})
        room = path.split("/")[2]
        if user not in self.members[room]:
            return httpx.Response(403, json={"errcode": "M_FORBIDDEN"})
        if path.endswith("/joined_members"):
            joined = {
                member: {"display_name": self.names.get(member)}
                for member in sorted(self.members[room])
            }
            return httpx.Response(200, json={"joined": joined})
        if path.endswith("/messages"):
            query = request.url.params
            assert query["dir"] == "b"
            events = [
                event for event in self.events.values() if event["room_id"] == room
            ]
            start = int(query.get("from", len(events)))
            end = max(0, start - int(query["limit"]))
            chunk = [
                event
                for event in reversed(events[end:start])
                if (user, event["event_id"]) not in self.hidden
            ]
            page = {"chunk": chunk, "start": str(start)}
            return httpx.Response(200, json=page | ({"end": str(end)} if end else {}))
        if "/state/m.room.member/" in path:
            joined = path.rsplit("/", 1)[1] in self.members[room]
            return httpx.Response(
                200, json={"membership": "join" if joined else "leave"}
            )
        if path.endswith("/state/m.room.encryption"):
            if room in self.encrypted:
                return httpx.Response(200, json={"algorithm": "m.megolm.v1.aes-sha2"})
            return httpx.Response(404, json={"errcode": "M_NOT_FOUND"})
        if "/send/" in path:
            if self.fail_sends:
                self.fail_sends -= 1
                self.on_failure()
                return httpx.Response(502, json={})
            self.sent.append((room, path.split("/")[4], json.loads(request.content)))
            event_id = f"$sent{len(self.sent)}"
            self.events[event_id] = {
                "room_id": room,
                "sender": user,
                "event_id": event_id,
                "type": path.split("/")[4],
                "content": self.sent[-1][2],
            }
            return httpx.Response(200, json={"event_id": event_id})
        if "/event/" in path:
            event = self.events.get(path.rsplit("/", 1)[1])
            if (
                event is None
                or event["room_id"] != room
                or (user, event["event_id"]) in self.hidden
            ):
                return httpx.Response(404, json={"errcode": "M_NOT_FOUND"})
            return httpx.Response(200, json=event)
        raise AssertionError(path)


class ScriptedProvider:
    """Stands in for an AI provider: `answer` maps (agent, prompt) to a completion."""

    def __init__(self):
        self.calls = []
        self.answer = None

    async def complete(self, agent, prompt):
        self.calls.append((agent.id, prompt))
        return await self.answer(agent, prompt)


class FakeService:
    """The outside service a tool reads from."""

    def __init__(self):
        self.requests = []
        self.answer = lambda request: httpx.Response(200, json={"celsius": 31})

    def __call__(self, request):
        self.requests.append(request)
        return self.answer(request)


class Gateway:
    def __init__(self, store, redis, worker, matrix, http, provider, service):
        self.store = store
        self.redis = redis
        self.worker = worker
        self.matrix = matrix
        self.http = http
        self.provider = provider
        self.service = service

    @property
    def mcp(self):
        return app.state.mcp

    @property
    def engine(self):
        return self.mcp.engine

    async def configure(self, **changes) -> Agent:
        agent = Agent.model_validate(
            {
                "id": "helper",
                "matrix_user_id": HELPER,
                "name": "Helper",
                "system_prompt": "Help.",
                "model": "test/model",
                "enabled": True,
                "mcp": {"enabled": True, "approval": "none"},
                "rooms": {
                    room: {
                        "share_with_provider": "openrouter",
                        "allowed_senders": [ALICE, BOB],
                    }
                    for room in (ROOM, OTHER_ROOM)
                },
                **changes,
            }
        )
        (self.worker.secret_dir / f"{agent.id}.token").write_text(
            agent.matrix_user_id[1:].partition(":")[0]
        )
        await self.store.save_agent(agent)
        return agent

    async def publish(self, draft=DOUBLE, scope="team", allowed=(BOB,)) -> str:
        owner = Principal(
            workspace=self.worker.tool_workspace, team=ROOM, user=ALICE, agent=HELPER
        )
        info = await self.engine.create(owner, draft)
        await self.engine.request_publication(
            owner, info["id"], scope, AutonomousTools()
        )
        await self.engine.approve(
            owner.workspace,
            info["id"],
            info["version"],
            scope,
            allowed_users=frozenset(allowed),
        )
        return info["id"]

    async def rpc(self, method, params=None, *, user="bob", path=MCP_PATH, **headers):
        return await self.http.post(
            path,
            headers={
                "Authorization": f"Bearer {user}",
                "Accept": "application/json, text/event-stream",
                "MCP-Protocol-Version": "2025-06-18",
                **headers,
            },
            json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}},
        )

    async def tools(self, **options) -> list[dict]:
        response = await self.rpc("tools/list", **options)
        assert response.status_code == 200, response.text
        return response.json()["result"]["tools"]

    async def call(self, name, arguments, **options) -> dict:
        response = await self.rpc(
            "tools/call", {"name": name, "arguments": arguments}, **options
        )
        assert response.status_code == 200, response.text
        return response.json()


@pytest_asyncio.fixture
async def gateway(tmp_path, monkeypatch):
    if not os.environ.get("GATEWAY_TEST_MONGODB_URI"):
        pytest.skip("disposable MongoDB and Redis are not configured")
    prefix = f"rimpo_test_{uuid4().hex}"
    matrix = FakeMatrix()
    provider = ScriptedProvider()
    service = FakeService()
    async with (
        AsyncMongoClient(
            os.environ["GATEWAY_TEST_MONGODB_URI"], tz_aware=True
        ) as mongo,
        Redis.from_url(os.environ["GATEWAY_TEST_REDIS_URL"]) as redis,
        httpx.AsyncClient(transport=httpx.MockTransport(matrix)) as matrix_http,
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as http,
        httpx.AsyncClient(transport=httpx.MockTransport(service)) as tool_http,
    ):
        store = Store(mongo[prefix])
        await store.initialize()
        worker = Worker(
            store,
            redis,
            matrix_http,
            "https://matrix.test",
            tmp_path,
            {"openrouter": provider},
            redis_prefix=prefix,
            tool_workspace="acme",
            admins=lambda: app.state.workspace_admins,
            network=Network(tool_http, parse_hosts("api.example.org")),
        )
        for name, value in {
            "store": store,
            "worker": worker,
            "mcp": McpTools(worker),
            "admin_token": OPERATOR_TOKEN,
            "workspace_admins": {ADMIN},
        }.items():
            monkeypatch.setattr(app.state, name, value, raising=False)
        try:
            ready, done = asyncio.Event(), asyncio.Event()

            async def serve():
                # Entered and left in one task, which a fixture cannot promise.
                async with app.state.mcp.run():
                    ready.set()
                    await done.wait()

            task = asyncio.create_task(serve())
            await ready.wait()
            yield Gateway(store, redis, worker, matrix, http, provider, service)
            done.set()
            await task
        finally:
            async for key in redis.scan_iter(f"{prefix}:*"):
                await redis.delete(key)
            await mongo.drop_database(prefix)
