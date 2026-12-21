import asyncio
import logging
import os
import secrets
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Annotated
from urllib.parse import urlsplit

import httpx
from fastapi import (
    APIRouter,
    Depends,
    FastAPI,
    Header,
    HTTPException,
    Request,
    Response,
)
from pydantic import Field
from pymongo import AsyncMongoClient
from pymongo.errors import DuplicateKeyError
from redis.asyncio import Redis

from .autonomous_tools import AutonomousToolEngine, AutonomousTools
from .autonomous_tools.engine import Conflict, ToolUnavailable
from .autonomous_tools.loop import ToolId
from .autonomous_tools.registry import Publication, Record
from .cors import WorkspaceCors, allowed_origins_from_env
from .integrations import Matrix, configured_providers, read_secret
from .mcp_server import Caller, McpTools
from .models import (
    Agent,
    AgentDirectoryEntry,
    AgentId,
    MatrixId,
    RoomAgentSummary,
    RoomId,
    WritableAgentId,
)
from .storage import Store
from .worker import Worker

audit_log = logging.getLogger("uvicorn.error")


def homeserver_url() -> str:
    url = os.environ["MATRIX_HOMESERVER"].rstrip("/")
    parts = urlsplit(url)
    if (
        not parts.hostname
        or parts.username
        or parts.password
        or parts.query
        or parts.fragment
    ):
        raise ValueError("invalid Matrix homeserver URL")
    if parts.scheme == "https" or (
        parts.scheme == "http" and parts.hostname in {"127.0.0.1", "localhost", "::1"}
    ):
        return url
    raise ValueError("Matrix homeserver requires HTTPS outside loopback")


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.admin_token = read_secret(Path(os.environ["GATEWAY_ADMIN_TOKEN_FILE"]))
    if len(app.state.admin_token) < 32:
        raise ValueError("administrator token must have at least 32 characters")
    app.state.allowed_origins = allowed_origins_from_env()
    secret_dir = Path(os.environ["MATRIX_TOKEN_DIR"])
    url = homeserver_url()
    app.state.workspace_admins = {
        item.strip()
        for item in os.environ.get("RIMPO_MATRIX_ADMINS", "").split(",")
        if item.strip()
    }
    async with (
        AsyncMongoClient[dict](
            os.environ["MONGODB_URI"], tz_aware=True, serverSelectionTimeoutMS=5000
        ) as mongo,
        Redis.from_url(os.environ["REDIS_URL"], socket_timeout=5) as redis,
        httpx.AsyncClient(timeout=10, follow_redirects=False) as matrix_http,
        httpx.AsyncClient(timeout=35, follow_redirects=False) as provider_http,
    ):
        store = Store(mongo.get_default_database())
        await store.initialize()
        await redis.execute_command("PING")
        worker = Worker(
            store,
            redis,
            matrix_http,
            url,
            secret_dir,
            configured_providers(provider_http),
            redis_prefix=os.environ.get("RIMPO_REDIS_PREFIX", "rimpo"),
            tool_workspace=os.environ.get("RIMPO_TOOL_WORKSPACE", "default"),
        )
        app.state.store = store
        app.state.worker = worker
        app.state.mcp = McpTools(worker)
        task = asyncio.create_task(worker.run())
        try:
            async with app.state.mcp.run():
                yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task


app = FastAPI(
    title="rimpo Agent Gateway",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)
app.state.allowed_origins = allowed_origins_from_env()
app.add_middleware(WorkspaceCors, allowed_origins=lambda: app.state.allowed_origins)


async def require_admin(
    request: Request, authorization: Annotated[str | None, Header()] = None
):
    expected = f"Bearer {request.app.state.admin_token}"
    if authorization is None or not secrets.compare_digest(
        authorization.encode(), expected.encode()
    ):
        raise HTTPException(401, "invalid administrator credentials")


async def matrix_session(
    request: Request, authorization: str | None
) -> tuple[Matrix, str]:
    scheme, _, token = (authorization or "").partition(" ")
    if (
        scheme.lower() != "bearer"
        or not token
        or not token.isascii()
        or any(character.isspace() for character in token)
    ):
        raise HTTPException(401, "Matrix session required")

    worker = request.app.state.worker
    matrix = Matrix(worker.matrix_http, worker.homeserver, token)
    try:
        identity = await matrix.whoami()
    except httpx.HTTPStatusError as error:
        if error.response.status_code in (401, 403):
            raise HTTPException(401, "Matrix session is invalid") from None
        raise HTTPException(502, "Matrix identity check unavailable") from None
    except (httpx.RequestError, ValueError, KeyError):
        raise HTTPException(502, "Matrix identity check unavailable") from None

    if not isinstance(identity, str):
        raise HTTPException(502, "Matrix identity check unavailable")
    return matrix, identity


async def require_workspace_admin(
    request: Request, authorization: Annotated[str | None, Header()] = None
):
    admins = request.app.state.workspace_admins
    if not admins:
        raise HTTPException(404, "workspace administration is disabled")
    _, identity = await matrix_session(request, authorization)
    if identity not in admins:
        raise HTTPException(403, "workspace administrator permission required")
    request.state.workspace_admin = identity


agents = APIRouter()


@app.get("/health")
async def health(request: Request):
    try:
        await request.app.state.store.jobs.database.command("ping")
        await request.app.state.worker.redis.ping()
    except Exception:
        raise HTTPException(503, "storage unavailable") from None
    return {"status": "ok"}


@agents.put("/agents/{agent_id}", response_model=Agent)
async def save_agent(agent_id: WritableAgentId, request: Request):
    # Return field-independent errors so accidental credentials in extra fields are never echoed.
    try:
        agent = Agent.model_validate(await request.json())
    except ValueError:
        raise HTTPException(422, "invalid agent configuration") from None
    if agent.id != agent_id:
        raise HTTPException(422, "agent id mismatch")
    if any(
        policy.share_with_provider != agent.provider for policy in agent.rooms.values()
    ):
        raise HTTPException(422, "room authorization must match the selected provider")
    if agent.provider == "anthropic" and agent.temperature > 1:
        raise HTTPException(422, "Anthropic temperature cannot exceed 1")
    if agent.enabled:
        if agent.provider not in request.app.state.worker.providers:
            raise HTTPException(422, "selected provider is not configured")
        try:
            identity = await request.app.state.worker.matrix(agent.id).whoami()
        except (OSError, ValueError, httpx.HTTPError, KeyError):
            raise HTTPException(422, "could not verify Matrix credentials") from None
        if identity != agent.matrix_user_id:
            raise HTTPException(422, "Matrix account differs from configured identity")
    try:
        await request.app.state.store.save_agent(agent)
    except DuplicateKeyError:
        raise HTTPException(
            409, "agent id and Matrix identity must be unique and stable"
        ) from None
    actor = getattr(request.state, "workspace_admin", None)
    if actor:
        audit_log.info("Workspace administrator %r saved agent %s", actor, agent_id)
    return agent


@agents.delete("/agents/{agent_id}", status_code=204)
async def delete_agent(agent_id: AgentId, request: Request):
    if not await request.app.state.store.delete_agent(agent_id):
        raise HTTPException(404, "agent not found")
    actor = getattr(request.state, "workspace_admin", None)
    if actor:
        audit_log.info("Workspace administrator %r deleted agent %s", actor, agent_id)


@agents.get("/agents", response_model=list[Agent])
async def list_agents(request: Request):
    return await request.app.state.store.list_agents()


@agents.get("/agents/{agent_id}/executions")
async def history(agent_id: AgentId, request: Request):
    if not await request.app.state.store.get_agent(agent_id):
        raise HTTPException(404, "agent not found")
    return await request.app.state.store.history(agent_id)


@app.get("/v1/workspace/rooms/{room_id}/agents", response_model=list[RoomAgentSummary])
async def room_agents(
    room_id: RoomId,
    request: Request,
    authorization: Annotated[str | None, Header()] = None,
):
    matrix, identity = await matrix_session(request, authorization)
    store = request.app.state.store
    try:
        if not await matrix.is_joined(room_id, identity):
            raise HTTPException(403, "room membership required")
        if not await matrix.is_plaintext(room_id) or await store.is_agent_account(
            identity
        ):
            return []
        candidates = [
            agent
            for agent in await store.list_agents()
            if agent.enabled
            and agent.provider in request.app.state.worker.providers
            and room_id in agent.rooms
            and agent.rooms[room_id].share_with_provider == agent.provider
            and identity in agent.rooms[room_id].allowed_senders
        ]
        if not candidates:
            return []
        members = await matrix.joined_members(room_id)
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(502, "Matrix room verification unavailable") from None

    return [
        RoomAgentSummary(
            matrixUserId=agent.matrix_user_id, name=agent.name, provider=agent.provider
        )
        for agent in candidates
        if agent.matrix_user_id in members
    ]


class McpResponse(Response):
    """Hands the request to the MCP transport, which writes the response itself."""

    def __init__(self, mcp: McpTools):
        super().__init__()
        self.mcp = mcp

    async def __call__(self, scope, receive, send):
        await self.mcp.handle(scope, receive, send)


@app.post("/v1/workspace/agents/{agent_id}/rooms/{room_id}/mcp")
async def mcp_endpoint(
    agent_id: AgentId,
    room_id: RoomId,
    request: Request,
    authorization: Annotated[str | None, Header()] = None,
    origin: Annotated[str | None, Header()] = None,
):
    # The MCP transport specification requires servers to validate Origin.
    if origin is not None and origin not in request.app.state.allowed_origins:
        raise HTTPException(403, "origin not allowed")
    _, identity = await matrix_session(request, authorization)
    request.state.mcp_caller = Caller(agent_id, room_id, identity)
    return McpResponse(request.app.state.mcp)


def tool_admin(request: Request) -> tuple[AutonomousToolEngine, str]:
    worker = request.app.state.worker
    return AutonomousToolEngine(
        request.app.state.store.tool_registry
    ), worker.tool_workspace


@agents.get("/tools/{tool_id}")
async def review_tool(tool_id: ToolId, request: Request):
    engine, workspace = tool_admin(request)
    tool = await engine.registry.get(tool_id)
    if tool is None or tool.owner.workspace != workspace:
        raise HTTPException(404, "tool unavailable")
    response = tool.model_dump(mode="json")
    response["metrics"] = {
        version.number: await engine.registry.metrics(tool.id, version.number)
        for version in tool.versions
    }
    return response


class ApproveTool(Publication):
    allowed_users: frozenset[MatrixId] = Field(
        default_factory=frozenset, max_length=100
    )


@agents.post("/tools/{tool_id}/approve")
async def approve_tool(tool_id: ToolId, approval: ApproveTool, request: Request):
    engine, workspace = tool_admin(request)
    tool = await engine.registry.get(tool_id)
    if tool is None or tool.owner.workspace != workspace:
        raise HTTPException(404, "publication request unavailable")
    store = request.app.state.store
    author = next(
        (
            agent
            for agent in await store.list_agents()
            if agent.matrix_user_id == tool.owner.agent
        ),
        None,
    )
    options = author.autonomous_tools if author and author.enabled else False
    policy = author.rooms.get(tool.owner.team) if author and tool.owner.team else None
    if (
        not isinstance(options, AutonomousTools)
        or not options.enabled
        or options.sharing == "private"
        or (approval.scope == "workspace" and options.sharing != "workspace_approved")
        or policy is None
        or tool.owner.user not in policy.allowed_senders
    ):
        raise HTTPException(403, "tool sharing denied by agent policy")
    try:
        published = await engine.approve(
            workspace,
            tool_id,
            approval.version,
            approval.scope,
            allowed_users=approval.allowed_users,
        )
    except ToolUnavailable:
        raise HTTPException(404, "publication request unavailable") from None
    except Conflict:
        raise HTTPException(409, "tool changed during review") from None
    audit_log.info(
        "Tool publication approved by %r for %s version %d (%s)",
        getattr(request.state, "workspace_admin", "operator"),
        tool_id,
        approval.version,
        approval.scope,
    )
    return published.published


class RollbackRequest(Record):
    version: int


@agents.post("/tools/{tool_id}/rollback")
async def rollback_tool(tool_id: ToolId, rollback: RollbackRequest, request: Request):
    engine, workspace = tool_admin(request)
    tool = await engine.registry.get(tool_id)
    if tool is None or tool.owner.workspace != workspace:
        raise HTTPException(404, "tool unavailable")
    try:
        tool.version(rollback.version)
    except ValueError:
        raise HTTPException(404, "version unavailable") from None
    try:
        # Revoke shared access while rolling back. A new request needs fresh approval.
        await engine.change(tool, active=rollback.version, pending=None, published=None)
    except Conflict:
        raise HTTPException(409, "tool changed during rollback") from None
    audit_log.info(
        "Tool rollback by %r for %s to version %d",
        getattr(request.state, "workspace_admin", "operator"),
        tool_id,
        rollback.version,
    )
    return {"id": tool_id, "version": rollback.version}


@app.get("/v1/workspace/directory/agents", response_model=list[AgentDirectoryEntry])
async def user_agents(
    request: Request,
    authorization: Annotated[str | None, Header()] = None,
):
    matrix, identity = await matrix_session(request, authorization)
    store = request.app.state.store
    try:
        if await store.is_agent_account(identity):
            return []
        candidates = [
            agent
            for agent in await store.list_agents()
            if agent.enabled
            and agent.provider in request.app.state.worker.providers
            and any(
                policy.share_with_provider == agent.provider
                and identity in policy.allowed_senders
                for policy in agent.rooms.values()
            )
        ]
        if not candidates:
            return []
        wanted = {room for agent in candidates for room in agent.rooms}
        rooms = sorted(wanted & await matrix.joined_rooms())
        callable_rooms: dict[str, set[str]] = {}
        for room_id in rooms:
            if await matrix.is_plaintext(room_id):
                callable_rooms[room_id] = await matrix.joined_members(room_id)
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(502, "Matrix room verification unavailable") from None

    entries = []
    for agent in candidates:
        room_ids = [
            room_id
            for room_id, members in callable_rooms.items()
            if room_id in agent.rooms
            and agent.rooms[room_id].share_with_provider == agent.provider
            and identity in agent.rooms[room_id].allowed_senders
            and agent.matrix_user_id in members
        ]
        if room_ids:
            entries.append(
                AgentDirectoryEntry(
                    id=agent.id,
                    name=agent.name,
                    matrixUserId=agent.matrix_user_id,
                    description=agent.description,
                    provider=agent.provider,
                    model=agent.model,
                    roomIds=room_ids,
                )
            )
    return entries


app.include_router(agents, prefix="/v1", dependencies=[Depends(require_admin)])
app.include_router(
    agents, prefix="/v1/workspace", dependencies=[Depends(require_workspace_admin)]
)
