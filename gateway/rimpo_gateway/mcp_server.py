"""Approved tools for external MCP clients. Every request is authorized on its own."""

import asyncio
import json
import logging
import re
from collections.abc import Callable
from collections.abc import Set as AbstractSet
from dataclasses import dataclass
from functools import wraps
from uuid import uuid4

import httpx
from mcp.server.lowlevel import Server
from mcp.server.streamable_http_manager import StreamableHTTPSessionManager
from mcp.shared.exceptions import MCPError
from mcp_types import (
    INTERNAL_ERROR,
    INVALID_PARAMS,
    INVALID_REQUEST,
    CallToolResult,
    ListToolsResult,
    TextContent,
    ToolAnnotations,
)
from mcp_types import Tool as McpTool

from .approvals import OPERATOR, AuditEntry, ToolCall
from .autonomous_tools import AutonomousToolEngine, Principal
from .autonomous_tools.registry import Tool, Version
from .models import Agent
from .worker import Worker

log = logging.getLogger("uvicorn.error")

PAGE_SIZE = 50
MAX_BODY_BYTES = 65536
# Each run is a subprocess with up to 384 MiB of address space.
MAX_CONCURRENT_RUNS = 2
ID_PREFIX = 16
TOOL_NAME = re.compile(r"[a-z][a-z0-9_]{0,39}-v[1-9][0-9]?-([0-9a-f]{16})")
CURSOR = re.compile(r"[0-9a-f]{64}")


@dataclass(frozen=True)
class Caller:
    """What the HTTP request asked for, with the identity its homeserver confirmed."""

    agent_id: str
    room_id: str
    user_id: str


def tool_name(tool: Tool, number: int) -> str:
    """Pins the version: a name listed before a new approval stops resolving."""
    return f"{tool.version(number).name[:40]}-v{number}-{tool.id[:ID_PREFIX]}"


def definition(tool: Tool, number: int) -> McpTool:
    version = tool.version(number)
    return McpTool(
        name=tool_name(tool, number),
        title=version.name,
        description=version.description,
        # The contract is an anyOf of objects; MCP requires the type at the root.
        input_schema={"type": "object", **version.input_schema},
        output_schema={
            "type": "object",
            "properties": {"result": version.output_schema},
            "required": ["result"],
        },
        annotations=ToolAnnotations(
            read_only_hint=True, idempotent_hint=True, open_world_hint=False
        ),
    )


def risk_of(version: Version) -> str:
    """Code with no way out of the sandbox is low risk. Anything else is high, and
    the engine refuses to run it."""
    return "high" if version.permissions or version.dependencies else "low"


def contained(handler):
    """Keep unexpected errors out of the SDK, which would log them with their text."""

    @wraps(handler)
    async def call(self, context, params):
        try:
            return await handler(self, context, params)
        except MCPError:
            raise
        except Exception as error:
            log.warning("MCP request failed (%s)", type(error).__name__)
            raise MCPError(INTERNAL_ERROR, "internal error") from None

    return call


def failure(message: str) -> CallToolResult:
    return CallToolResult(
        content=[TextContent(type="text", text=message)], is_error=True
    )


class McpTools:
    def __init__(self, worker: Worker, admins: Callable[[], AbstractSet[str]]):
        self.worker = worker
        self.admins = admins
        self.engine = AutonomousToolEngine(worker.store.tool_registry)
        self.runs = asyncio.Semaphore(MAX_CONCURRENT_RUNS)
        self.sessions = StreamableHTTPSessionManager(
            Server(
                "rimpo-agent-gateway",
                on_list_tools=self.list_tools,
                on_call_tool=self.call_tool,
            ),
            json_response=True,
            stateless=True,
            max_request_body_size=MAX_BODY_BYTES,
        )
        self.run = self.sessions.run
        self.handle = self.sessions.handle_request

    async def authorize(self, caller: Caller) -> tuple[Agent, Principal]:
        """Apply the current policy, as for a request sent in the room."""
        try:
            agent = await self.worker.store.get_agent(caller.agent_id)
            allowed = (
                agent is not None
                and agent.mcp.enabled
                and await self.worker.authorized(
                    agent,
                    self.worker.matrix(agent.id),
                    {
                        "room_id": caller.room_id,
                        "sender": caller.user_id,
                        "provider": agent.provider,
                    },
                    # Approvals and the audit log store arguments in the clear.
                    plaintext_only=True,
                )
            )
        except (httpx.HTTPError, OSError, ValueError, KeyError):
            raise MCPError(INTERNAL_ERROR, "authorization check unavailable") from None
        if agent is None or not allowed:
            log.info("MCP access denied to %r for %s", caller.user_id, caller.agent_id)
            raise MCPError(INVALID_REQUEST, "access denied")
        return agent, Principal(
            workspace=self.worker.tool_workspace,
            team=caller.room_id,
            user=caller.user_id,
            agent=agent.matrix_user_id,
        )

    @contained
    async def list_tools(self, context, params) -> ListToolsResult:
        _, principal = await self.authorize(context.request.state.mcp_caller)
        cursor = params.cursor if params else None
        if cursor is not None and not CURSOR.fullmatch(cursor):
            raise MCPError(INVALID_PARAMS, "invalid cursor")
        tools, following = await self.engine.discover_published(
            principal, PAGE_SIZE, cursor or ""
        )
        return ListToolsResult(
            tools=[definition(tool, number) for tool, number in tools],
            next_cursor=following,
        )

    async def find(self, principal: Principal, name: str) -> tuple[Tool, int]:
        if match := TOOL_NAME.fullmatch(name):
            # A prefix sorts right before every ID that starts with it.
            tools, _ = await self.engine.discover_published(
                principal, 1, after=match.group(1)
            )
            for tool, number in tools:
                if tool_name(tool, number) == name:
                    return tool, number
        raise MCPError(INVALID_PARAMS, "tool unavailable")

    async def claim_approval(
        self, agent: Agent, call: ToolCall, run_id: str
    ) -> CallToolResult | None:
        """Use up an approval of this exact call, or say why it cannot run yet."""
        approvals = self.worker.store.approvals
        approvers = {*self.admins(), OPERATOR}
        approval = await approvals.current(call, approvers)
        if approval is None:
            # Requests count too, so a client cannot flood the administrators.
            if not await self.worker.reserve(agent):
                return failure("daily request limit reached")
            approval = await approvals.request(call)
            if approval is None:
                return failure("this call is already being processed; try again")
            await self.worker.store.audit.add(
                AuditEntry(
                    actor=call.requester,
                    action="approval.request",
                    target=approval.id,
                    details=call.model_dump(),
                )
            )
        if approval.status == "denied":
            return failure("an administrator denied this call")
        if approval.status == "pending":
            return failure(
                f"approval required: request {approval.id} waits for an administrator "
                f"until {approval.expires_at:%Y-%m-%d %H:%M} UTC. "
                "Repeat the same call once it is approved."
            )
        if not await self.worker.reserve(agent):
            return failure("daily request limit reached")
        if not await approvals.consume(call, approvers, run_id):
            return failure("approval already used or no longer valid")
        return None

    @contained
    async def call_tool(self, context, params) -> CallToolResult:
        caller = context.request.state.mcp_caller
        # Someone without access never holds a slot. The check inside is the one that
        # counts: it follows any wait, so the decision is current when the tool runs.
        await self.authorize(caller)
        async with self.runs:
            agent, principal = await self.authorize(caller)
            tool, number = await self.find(principal, params.name)
            arguments = params.arguments or {}
            try:
                self.engine.check_arguments(tool, number, arguments)
            except (ValueError, RecursionError):
                return failure("arguments do not match tool schema or size limit")
            version = tool.version(number)
            call = ToolCall(
                agent_id=agent.id,
                room_id=caller.room_id,
                requester=caller.user_id,
                tool_id=tool.id,
                tool_version=number,
                tool_name=version.name,
                risk=risk_of(version),
                parameters=arguments,
            )
            run_id = uuid4().hex
            if agent.mcp.approval == "each_call":
                if refusal := await self.claim_approval(agent, call, run_id):
                    return refusal
            elif not await self.worker.reserve(agent):
                return failure("daily request limit reached")

            async def audit(outcome: str, **details):
                await self.worker.store.audit.add(
                    AuditEntry(
                        actor=caller.user_id,
                        action="tool.run",
                        outcome=outcome,
                        target=run_id,
                        details=details,
                    )
                )

            # Recorded first: a run that cannot be audited does not happen.
            await audit("started", **call.model_dump(), approval=agent.mcp.approval)
            try:
                result = await self.engine.run(tool, number, arguments)
            except ValueError as error:
                await audit("failed", error=str(error))
                return failure(str(error))
            await audit("ok")
        return CallToolResult(
            content=[TextContent(type="text", text=json.dumps(result))],
            structured_content={"result": result},
        )
