"""Runs single tool calls that are authorized one by one, and tells the room about them."""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from collections.abc import Set as AbstractSet
from typing import TYPE_CHECKING, Literal
from uuid import uuid4

import httpx
from pydantic import JsonValue

from .approvals import OPERATOR, Approval, AuditEntry, ToolCall
from .autonomous_tools.registry import Tool, Version
from .connections import CALL_PREFIX, PERMISSIONS, approved_request
from .github import Unconfirmed
from .integrations import APPROVAL_KEY
from .models import Agent

if TYPE_CHECKING:
    from .worker import Worker

log = logging.getLogger(__name__)

# What a request looks like in clients that do not know it.
DECIDED = {"approved": "Approved", "denied": "Denied"}


Action = Literal["tool.run", "connection.read", "connection.write", "connection.use"]


class CallRefused(ValueError):
    """The call did not run. The text says why, and is safe to show the caller."""


def risk_of(version: Version) -> Literal["low", "high"]:
    """Code with no way out of the sandbox is low risk. Anything else is high."""
    return "high" if version.permissions or version.dependencies else "low"


def needs_approval(call: ToolCall, policy: Literal["each_call", "none"]) -> bool:
    """The one place that decides whether an administrator has to allow a call. An
    agent's setting cannot waive it for what leaves the sandbox."""
    return policy == "each_call" or call.risk == "high"


def approval_content(approval: Approval) -> dict:
    """What the room sees: who asked for which tool, never the arguments."""
    outcome = DECIDED.get(
        approval.status,
        f"An administrator can answer until {approval.expires_at:%H:%M} UTC",
    )
    return {
        "msgtype": "m.notice",
        "body": f"{approval.requester} wants to run {approval.tool_name}. {outcome}.",
        "m.mentions": {},
        APPROVAL_KEY: {
            "version": 1,
            "id": approval.id,
            "status": approval.status,
            "requester": approval.requester,
            "tool": approval.tool_name,
            "expires_at": approval.expires_at.isoformat(),
            **({"automatic": True} if approval.automatic else {}),
        },
    }


class ToolCalls:
    def __init__(self, worker: "Worker", admins: Callable[[], AbstractSet[str]]):
        self.worker = worker
        self.admins = admins

    @property
    def approvals(self):
        return self.worker.store.approvals

    def approvers(self) -> set[str]:
        return {*self.admins(), OPERATOR}

    async def run(
        self,
        agent: Agent,
        room_id: str,
        requester: str,
        tool: Tool,
        number: int,
        arguments: dict[str, JsonValue],
        *,
        policy: Literal["each_call", "none"] = "each_call",
        relation: dict | None = None,
    ) -> JsonValue:
        """Run a call whose person, room and agent the caller has just authorized."""
        version = tool.version(number)
        call = ToolCall(
            agent_id=agent.id,
            room_id=room_id,
            requester=requester,
            tool_id=tool.id,
            tool_version=number,
            tool_name=version.name,
            risk=risk_of(version),
            permissions=version.permissions,
            parameters=arguments,
        )
        return await self.perform(
            agent,
            call,
            lambda: self.worker.engine.run(tool, number, arguments),
            "tool.run",
            policy=policy,
            relation=relation,
        )

    async def read_connection(
        self,
        agent: Agent,
        room_id: str,
        requester: str,
        connection: str,
        operation: str,
        arguments: dict[str, JsonValue],
        *,
        relation: dict | None = None,
    ) -> JsonValue:
        """Read from a connected service, for a person, room and agent the caller has
        just authorized. The connection itself is checked here."""
        connections = self.worker.connections
        request = await connections.resolve(
            agent.id, room_id, connection, operation, arguments
        )
        call = ToolCall(
            agent_id=agent.id,
            room_id=room_id,
            requester=requester,
            tool_id=request.tool_id,
            tool_version=request.revision,
            tool_name=request.tool_name,
            risk="high",
            permissions=PERMISSIONS,
            parameters=request.parameters,
        )
        return await self.perform(
            agent,
            call,
            lambda: connections.read(request),
            "connection.read",
            relation=relation,
        )

    async def use_connection_tool(
        self,
        agent: Agent,
        room_id: str,
        requester: str,
        connection: str,
        name: str,
        arguments: dict[str, JsonValue],
        *,
        only_approved: bool = False,
        relation: dict | None = None,
    ) -> JsonValue:
        """Call a tool of an MCP server, for a person, room and agent the caller has just
        authorized. What the server says about the tool changes nothing here."""
        connections = self.worker.connections
        request = await connections.resolve_tool(
            agent.id, room_id, connection, name, arguments
        )
        call = ToolCall(
            agent_id=agent.id,
            room_id=room_id,
            requester=requester,
            tool_id=request.tool_id,
            tool_version=request.revision,
            tool_name=request.tool_name,
            risk="high",
            permissions=(request.permission,),
            parameters=request.parameters,
        )
        if only_approved:
            known = await self.approvals.current(call, self.approvers())
            if known is None or known.status != "approved":
                raise CallRefused(
                    "a new call can't be asked for after reading from outside: the person "
                    "has to ask for it in a new message"
                )
        return await self.perform(
            agent,
            call,
            lambda: connections.use_tool(request),
            "connection.use",
            relation=relation,
        )

    async def perform(
        self,
        agent: Agent,
        call: ToolCall,
        execute: Callable[[], Awaitable[JsonValue]],
        action: Action,
        *,
        policy: Literal["each_call", "none"] = "each_call",
        relation: dict | None = None,
    ) -> JsonValue:
        run_id = uuid4().hex
        if needs_approval(call, policy):
            policy = "each_call"
            await self.claim(agent, call, run_id, relation)
        elif not await self.worker.reserve(agent):
            raise CallRefused("daily request limit reached")
        try:
            return await self.audited(call, run_id, execute, action, policy)
        except ValueError as error:
            raise CallRefused(str(error)) from None

    async def audited[T](
        self,
        call: ToolCall,
        run_id: str,
        execute: Callable[[], Awaitable[T]],
        action: Action,
        policy: Literal["each_call", "none"] = "each_call",
    ) -> T:
        """Carry out a call that was just allowed, with its start and end on record."""

        async def audit(outcome: str, **details):
            await self.worker.store.audit.add(
                AuditEntry(
                    actor=call.requester,
                    action=action,
                    outcome=outcome,
                    target=run_id,
                    details=details,
                )
            )

        # Recorded first: a run that cannot be audited does not happen.
        await audit("started", **call.model_dump(mode="json"), approval=policy)
        try:
            result = await execute()
        except Unconfirmed as error:
            await audit("unknown", error=str(error))
            raise
        except ValueError as error:
            await audit("failed", error=str(error))
            raise
        except asyncio.CancelledError:
            if action == "connection.use":
                await audit("unknown", error="stopped before the server answered")
            raise
        await audit("ok")
        return result

    async def claim(
        self, agent: Agent, call: ToolCall, run_id: str, relation: dict | None
    ):
        """Use up an approval of this exact call, or say why it cannot run yet."""
        approval = await self.ask(agent, call, relation)
        if approval.status == "pending":
            raise CallRefused(
                f"approval required: request {approval.id} waits for an administrator "
                f"until {approval.expires_at:%Y-%m-%d %H:%M} UTC. "
                "Repeat the same call once it is approved."
            )
        if not await self.worker.reserve(agent):
            raise CallRefused("daily request limit reached")
        if not await self.approvals.consume(call, self.approvers(), run_id):
            raise CallRefused("approval already used or no longer valid")

    async def ask(
        self,
        agent: Agent,
        call: ToolCall,
        relation: dict | None,
        automatic: bool = False,
    ) -> Approval:
        """The live request for this exact call. Makes one if there is none."""
        if not call.requester.startswith("@"):
            # An event or a schedule started the run. It can neither ask an administrator for anything
            # nor use what one allowed.
            raise CallRefused("not available in a run that no person asked for")
        approval = await self.approvals.current(call, self.approvers())
        if approval is None:
            # Requests count too, so nobody can flood the administrators.
            if not await self.worker.reserve(agent):
                raise CallRefused("daily request limit reached")
            approval = await self.approvals.request(call, automatic)
            if approval is None:
                raise CallRefused("this call is already being processed; try again")
            await self.worker.store.audit.add(
                AuditEntry(
                    actor=call.requester,
                    action="approval.request",
                    target=approval.id,
                    details=call.model_dump(mode="json"),
                )
            )
            await self.announce(agent, approval, relation)
        if approval.status == "denied":
            raise CallRefused("an administrator denied this call")
        return approval

    async def approved(self, agent: Agent, room_id: str, requester: str) -> list[dict]:
        return [
            approved_request(approval.parameters)
            if approval.tool_id.startswith(CALL_PREFIX)
            else {"id": approval.tool_id, "arguments": approval.parameters}
            for approval in await self.approvals.approved(
                agent.id, room_id, requester, self.approvers()
            )
        ]

    async def announce(self, agent: Agent, approval: Approval, relation: dict | None):
        content = approval_content(approval)
        if relation:
            content["m.relates_to"] = relation
        event_id = await self.post(agent, approval, approval.id, content)
        if event_id is None:
            return
        current = await self.approvals.set_event(approval.id, event_id)
        if current and current.status in DECIDED:
            # Answered while the notice was on its way.
            await self.show_decision(current)

    async def show_decision(self, approval: Approval):
        """Update the request in the room, once an administrator has answered it."""
        agent = await self.worker.store.get_agent(approval.agent_id)
        if approval.event_id is None or agent is None:
            return
        content = approval_content(approval)
        await self.post(
            agent,
            approval,
            f"{approval.id}-{approval.status}",
            {
                **content,
                "body": f"* {content['body']}",
                "m.new_content": content,
                "m.relates_to": {
                    "rel_type": "m.replace",
                    "event_id": approval.event_id,
                },
            },
        )

    async def post(
        self, agent: Agent, approval: Approval, transaction_id: str, content: dict
    ) -> str | None:
        """The notice is a courtesy: the request stands without it."""
        try:
            matrix = self.worker.matrix(agent.id)
            if not await matrix.is_plaintext(approval.room_id):
                return None
            return await matrix.send(
                approval.room_id, "m.room.message", transaction_id, content
            )
        except (httpx.HTTPError, OSError, ValueError, KeyError) as error:
            log.warning("Approval notice not sent (%s)", type(error).__name__)
            return None
