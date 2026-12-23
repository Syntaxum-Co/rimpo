import asyncio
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
    Query,
    Request,
    Response,
)
from pydantic import BaseModel, Field, SecretStr
from pymongo import AsyncMongoClient
from pymongo.errors import DuplicateKeyError
from redis.asyncio import Redis

from .admin_audit import audit
from .approvals import (
    OPERATOR,
    Approval,
    ApprovalId,
    AuditCursor,
    Decision,
)
from .autonomous_tools import AutonomousToolEngine, AutonomousTools
from .autonomous_tools.engine import Conflict, ToolUnavailable
from .autonomous_tools.loop import ToolId
from .autonomous_tools.network import Network, network_client, parse_hosts
from .autonomous_tools.registry import Publication, Record
from .connections_api import router as connections_router
from .calendars.accounts import CalendarAccounts, CalendarSettings
from .calendars.api import router as calendars_router
from .calendars.events import Calendars
from .cors import WorkspaceCors, allowed_origins_from_env
from .encryption import Encryption, EncryptionUnavailable
from .github import GitHub
from .integrations import Matrix, configured_providers, read_secret
from .mcp_client import McpClient, parse_servers
from .mcp_server import Caller, McpTools
from .memory import Note
from .models import (
    Agent,
    AgentDirectoryEntry,
    AgentId,
    MatrixId,
    RoomAgentSummary,
    RoomId,
    WritableAgentId,
)
from .reading.api import router as reading_router
from .schedules_api import router as schedules_router
from .storage import Store
from .webhooks import WebhookSettings
from .webhooks_api import deliveries as webhook_deliveries
from .webhooks_api import router as webhooks_router
from .worker import Worker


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
    connection_keys = os.environ.get("RIMPO_CONNECTION_KEYS_DIR")
    tool_hosts = parse_hosts(os.environ.get("RIMPO_TOOL_HOSTS", ""))
    mcp_servers = parse_servers(
        os.environ.get("RIMPO_MCP_SERVERS", ""),
        os.environ.get("RIMPO_MCP_PRIVATE_HOSTS", ""),
    )
    webhooks = WebhookSettings.from_env()
    calendars = CalendarSettings.from_env()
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
        network_client() as tool_http,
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
            encryption=Encryption.from_env(store.encryption),
            admins=lambda: app.state.workspace_admins,
            network=Network(tool_http, tool_hosts),
            github=GitHub(
                tool_http, Path(connection_keys) if connection_keys else None
            ),
            mcp=McpClient(
                mcp_servers, Path(connection_keys) if connection_keys else None
            ),
            webhooks=webhooks,
            calendars=Calendars(
                CalendarAccounts(store.calendars, calendars, tool_http), tool_http
            ),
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
    if agent.encryption.enabled and request.app.state.worker.encryption is None:
        raise HTTPException(422, "encrypted rooms are not configured on this Gateway")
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
    await audit(
        request,
        "agent.save",
        agent_id,
        details={
            "enabled": agent.enabled,
            "mcp": agent.mcp.model_dump(),
            "delegates": sorted(agent.delegates),
            "room_memory": agent.room_memory,
            "encryption": agent.encryption.model_dump(),
            "rooms": sorted(agent.rooms),
        },
    )
    return agent


@agents.delete("/agents/{agent_id}", status_code=204)
async def delete_agent(agent_id: AgentId, request: Request):
    if not await request.app.state.store.delete_agent(agent_id):
        raise HTTPException(404, "agent not found")
    encryption = request.app.state.worker.encryption
    if encryption is not None:
        await encryption.erase(agent_id)
    await audit(request, "agent.delete", agent_id)


@agents.get("/agents", response_model=list[Agent])
async def list_agents(request: Request):
    return await request.app.state.store.list_agents()


@agents.get("/agents/{agent_id}/executions")
async def history(agent_id: AgentId, request: Request):
    if not await request.app.state.store.get_agent(agent_id):
        raise HTTPException(404, "agent not found")
    return await request.app.state.store.history(agent_id)


@agents.get("/agents/{agent_id}/rooms/{room_id}/memory", response_model=list[Note])
async def room_memory(agent_id: AgentId, room_id: RoomId, request: Request):
    return await request.app.state.store.memory.notes(agent_id, room_id)


@agents.delete("/agents/{agent_id}/rooms/{room_id}/memory", status_code=204)
async def clear_room_memory(agent_id: AgentId, room_id: RoomId, request: Request):
    if not await request.app.state.store.memory.clear(agent_id, room_id):
        raise HTTPException(404, "no notes for this agent and room")
    await audit(request, "memory.clear", agent_id, details={"room": room_id})


class EncryptionStatus(BaseModel):
    """`state` is `off`, `ready`, `starting` or what keeps the device from working."""

    state: str
    device_id: str | None = None
    fingerprint: str | None = None
    cross_signed: bool = False
    # Cross-signing keys seen for people whose identity changed.
    changed_identities: dict[MatrixId, list[str]] = Field(default_factory=dict)


class AcceptedIdentity(BaseModel):
    key: str = Field(min_length=1, max_length=100)


@agents.get("/agents/{agent_id}/encryption", response_model=EncryptionStatus)
async def encryption_status(agent_id: AgentId, request: Request):
    store = request.app.state.store
    agent = await store.get_agent(agent_id)
    if agent is None:
        raise HTTPException(404, "agent not found")
    record = await store.encryption.device(agent_id)
    encryption = request.app.state.worker.encryption
    if not agent.enabled or not agent.encryption.enabled:
        state = "off"
    elif encryption is None:
        state = "not_configured"
    else:
        state = encryption.state(agent_id)
    return EncryptionStatus(
        state=state,
        device_id=record.device_id if record else None,
        fingerprint=record.ed25519 if record else None,
        cross_signed=record.cross_signed if record else False,
        changed_identities=await store.encryption.changed_identities(agent_id),
    )


@agents.post("/agents/{agent_id}/encryption/reset", status_code=204)
async def reset_encryption(agent_id: AgentId, request: Request):
    """Let the agent start over on a new Matrix session after losing its keys."""
    store, worker = request.app.state.store, request.app.state.worker
    if worker.encryption is None or await store.get_agent(agent_id) is None:
        raise HTTPException(404, "agent not found")
    record = await store.encryption.device(agent_id)
    try:
        session = await worker.matrix(agent_id).session()
        device_id = session["device_id"]
        published = await worker.matrix(agent_id).device_key(
            session["user_id"], device_id
        )
    except (OSError, ValueError, httpx.HTTPError, KeyError):
        raise HTTPException(422, "could not verify Matrix credentials") from None
    # Others already know the keys of this device, and would reject different ones.
    if published or (record and record.device_id == device_id):
        raise HTTPException(409, "sign the agent in again and replace its token first")
    await worker.encryption.release(agent_id)
    await store.encryption.remove_device(agent_id)
    await audit(request, "encryption.reset", agent_id, details={"device": device_id})


class AccountProof(BaseModel):
    password: SecretStr = Field(min_length=1, max_length=1000)


@agents.post("/agents/{agent_id}/encryption/cross-signing", status_code=204)
async def replace_cross_signing(
    agent_id: AgentId, body: AccountProof, request: Request
):
    """Replace the agent account's cross-signing identity with one the Gateway holds.
    The password proves the account to the homeserver now and is not kept."""
    worker = request.app.state.worker
    agent = await request.app.state.store.get_agent(agent_id)
    if worker.encryption is None or agent is None or not agent.encryption.enabled:
        raise HTTPException(404, "agent not found")
    if worker.encryption.state(agent_id) != "cross_signing_refused":
        raise HTTPException(409, "the homeserver has not refused this agent's identity")
    try:
        await worker.encryption.device(
            agent, worker.matrix(agent_id), body.password.get_secret_value()
        )
    except EncryptionUnavailable as error:
        raise HTTPException(409, f"still not ready: {error.state}") from None
    except (OSError, ValueError, httpx.HTTPError, KeyError):
        raise HTTPException(502, "homeserver unavailable") from None
    await audit(request, "encryption.cross_sign", agent_id)


@agents.post(
    "/agents/{agent_id}/encryption/identities/{user_id:path}/accept", status_code=204
)
async def accept_identity(
    agent_id: AgentId, user_id: MatrixId, body: AcceptedIdentity, request: Request
):
    records = request.app.state.store.encryption
    if not await records.accept_identity(agent_id, user_id, body.key):
        raise HTTPException(409, "not the only new identity seen for this person")
    await audit(
        request,
        "encryption.accept_identity",
        agent_id,
        details={"user": user_id, "key": body.key},
    )


def serves_encrypted_rooms(request: Request, agent: Agent) -> bool:
    if not agent.encryption.enabled:
        return False
    encryption = request.app.state.worker.encryption
    return encryption is not None and encryption.state(agent.id) == "ready"


@app.get(
    "/v1/workspace/rooms/{room_id}/agents",
    response_model=list[RoomAgentSummary],
    response_model_exclude_defaults=True,
)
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
        plaintext = await matrix.is_plaintext(room_id)
        if await store.is_agent_account(identity):
            return []
        candidates = [
            agent
            for agent in await store.list_agents()
            if agent.enabled
            and agent.provider in request.app.state.worker.providers
            and room_id in agent.rooms
            and agent.rooms[room_id].share_with_provider == agent.provider
            and identity in agent.rooms[room_id].allowed_senders
            and (plaintext or serves_encrypted_rooms(request, agent))
        ]
        if not candidates:
            return []
        members = await matrix.joined_members(room_id)
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(502, "Matrix room verification unavailable") from None

    return [
        RoomAgentSummary(
            matrixUserId=agent.matrix_user_id,
            name=agent.name,
            provider=agent.provider,
            e2ee=serves_encrypted_rooms(request, agent),
            files=bool(agent.autonomous_tools and agent.autonomous_tools.enabled),
            reads=True,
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
    await audit(
        request,
        "tool.publish",
        tool_id,
        outcome="approved",
        details=approval.model_dump(mode="json"),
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
    await audit(
        request, "tool.rollback", tool_id, details={"version": rollback.version}
    )
    return {"id": tool_id, "version": rollback.version}


@agents.get("/approvals", response_model=list[Approval])
async def pending_approvals(request: Request):
    return await request.app.state.store.approvals.pending()


@agents.post("/approvals/{approval_id}/decision", response_model=Approval)
async def decide_approval(approval_id: ApprovalId, body: Decision, request: Request):
    approvals = request.app.state.store.approvals
    approver = getattr(request.state, "workspace_admin", OPERATOR)
    decided = await approvals.decide(approval_id, approver, body.decision)
    if decided is None:
        existing = await approvals.get(approval_id)
        if existing is None:
            raise HTTPException(404, "approval request not found")
        await audit(
            request,
            "approval.decide",
            approval_id,
            outcome="refused",
            details={"decision": body.decision},
        )
        # An MCP client holds its user's session, and could approve its own calls.
        if existing.requester == approver and body.decision == "approve":
            raise HTTPException(403, "another administrator must approve this call")
        raise HTTPException(409, "approval request is no longer pending")
    await audit(request, "approval.decide", approval_id, outcome=decided.status)
    await request.app.state.worker.tool_calls.show_decision(decided)
    if decided.automatic:
        request.app.state.worker.issues.wake.set()
    return decided


@agents.get("/audit")
async def audit_entries(
    request: Request,
    before: AuditCursor | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
):
    return await request.app.state.store.audit.page(before, limit)


@app.get(
    "/v1/workspace/directory/agents",
    response_model=list[AgentDirectoryEntry],
    response_model_exclude_defaults=True,
)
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
        e2ee = {a.id for a in candidates if serves_encrypted_rooms(request, a)}
        wanted = {room for agent in candidates for room in agent.rooms}
        rooms = sorted(wanted & await matrix.joined_rooms())
        callable_rooms: dict[str, set[str]] = {}
        encrypted_rooms = set()
        for room_id in rooms:
            if not await matrix.is_plaintext(room_id):
                encrypted_rooms.add(room_id)
            if room_id not in encrypted_rooms or any(
                room_id in agent.rooms and agent.id in e2ee for agent in candidates
            ):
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
            and (room_id not in encrypted_rooms or agent.id in e2ee)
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
                    e2ee=agent.id in e2ee,
                )
            )
    return entries


app.include_router(reading_router, prefix="/v1/workspace")
app.include_router(calendars_router, prefix="/v1/workspace")
agents.include_router(connections_router)
agents.include_router(webhooks_router)
agents.include_router(schedules_router)
app.include_router(webhook_deliveries, prefix="/v1")
app.include_router(agents, prefix="/v1", dependencies=[Depends(require_admin)])
app.include_router(
    agents, prefix="/v1/workspace", dependencies=[Depends(require_workspace_admin)]
)
