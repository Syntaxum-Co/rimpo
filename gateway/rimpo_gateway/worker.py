import asyncio
import json
import logging
import secrets
from collections.abc import Awaitable, Callable
from collections.abc import Set as AbstractSet
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from functools import partial
from pathlib import Path

import httpx
from pydantic import JsonValue, ValidationError

from .autonomous_tools import AutonomousToolEngine, Principal
from .autonomous_tools.loop import Budget, Host, HostFile, TurnResult, run_with_tools
from .autonomous_tools.network import Network
from .autonomous_tools.registry import Tool
from .connections import Connections
from .encryption import (
    Device,
    Encryption,
    EncryptionUnavailable,
    Unreadable,
    Untrusted,
    room_settings,
    supported,
)
from .encryption_storage import UNREADABLE_AFTER
from .files.refusals import FileRefused
from .files.request import read_file_request
from .files.session import SharedFile, post_file, refusal_content
from .github import OPERATIONS, GitHub
from .integrations import REPORT_EVENT, STEPS_KEY, Matrix, Provider, read_secret
from .issues import Issues
from .mcp_client import CALL_SECONDS, McpClient
from .models import MAX_QUEUE_AGE, PROVIDER_NAMES, Agent, Completion, Invocation, Report
from .present import UI_KEY, draws_surfaces, surface_id
from .calendars.accounts import CalendarAccounts
from .calendars.events import Calendars
from .calendars.questions import CalendarQuestions
from .reading.service import Readings
from .schedule_texts import TEXTS
from .schedules import Schedules
from .storage import Store
from .taps import ACTION_EVENT, REPEAT_SECONDS, published_prompt, read_tap
from .tool_calls import ToolCalls
from .unattended import asked_by_person
from .webhooks import Webhooks, WebhookSettings

log = logging.getLogger(__name__)

# Agents in one chain, counting the one that was asked.
MAX_CHAIN = 3
DELEGATION_MARGIN = 10
# For closing a session with a server, and then answering.
CALL_MARGIN = 10
MAX_DELEGATED_ANSWER = 4000
DELIVERY_ATTEMPTS = 3
RETRY_DELAY = 2


UNREADABLE_NOTICE = (
    "Não consegui ler uma mensagem sua. Se ela era para mim, envie de novo."
)
# What the homeserver sent, without fields that are not needed to open it again.
EVENT_FIELDS = ("type", "content", "sender", "event_id", "origin_server_ts")


# What a tool call looks like in the room. Looking tools up is left out: it is not work done.
STEP_LABELS = {
    "execute_tool": "Use a tool",
    "create_tool": "Create a tool",
    "test_tool": "Test a tool",
    "update_tool": "Improve a tool",
    "publish_tool": "Ask for approval to share a tool",
    "delegate": "Ask another agent",
    "remember": "Save a note",
    "forget": "Delete a note",
    "read_connection": "Read a connected service",
    "query_file": "Read the file",
    "send_file": "Create a file",
    "create_issue": "Ask for approval to create an issue",
    "use_connection_tool": "Use a connected service",
}
MAX_ROOM_STEPS = 30
MAX_APPROVED_BYTES = 4000


class DeliveryDenied(Exception):
    pass


@dataclass(frozen=True)
class Run:
    """One agent's part in answering a request."""

    id: str
    root_id: str
    # Agent IDs from the one that was asked down to this one.
    chain: tuple[str, ...]
    # The person, room and confirmed provider never change along the chain.
    job: dict
    budget: Budget
    # What the whole chain did, in order, to show in the room.
    steps: list[dict] = field(default_factory=list)
    file: SharedFile | None = None


def related(relation: dict) -> dict:
    return {"m.relates_to": relation} if relation else {}


def steps_content(steps: list[dict], relation: dict) -> dict:
    """The notice that lists what was done for an answer; its text is for other clients."""
    marks = {"done": "✓", "failed": "✗"}
    return {
        "msgtype": "m.notice",
        "body": "\n".join(f"{marks[step['status']]} {step['label']}" for step in steps),
        "m.mentions": {},
        **related(relation),
        STEPS_KEY: {"version": 1, "state": "done", "steps": steps},
    }


def may_send(
    agent: Agent, room_id: str, sender: object, agent_accounts: set[str]
) -> bool:
    policy = agent.rooms.get(room_id)
    return bool(
        policy
        and policy.share_with_provider == agent.provider
        and isinstance(sender, str)
        and sender not in agent_accounts
        and sender in policy.allowed_senders
    )


def thread_root(content: dict) -> str | None:
    relation = content.get("m.relates_to")
    if isinstance(relation, dict) and relation.get("rel_type") == "m.thread":
        return relation.get("event_id")
    return None


def invocation_from_event(
    agent: Agent, room_id: str, event: dict, agent_accounts: set[str]
) -> Invocation | None:
    sender = event.get("sender")
    if not may_send(agent, room_id, sender, agent_accounts):
        return None
    content = event.get("content")
    if not isinstance(content, dict):
        return None
    relation = content.get("m.relates_to")
    if (
        event.get("type") != "m.room.message"
        or content.get("msgtype") != "m.text"
        or (isinstance(relation, dict) and relation.get("rel_type") == "m.replace")
    ):
        return None
    body = content.get("body")
    if not isinstance(body, str):
        return None
    command = f"!agent {agent.id} "
    mentions = content.get("m.mentions")
    mentioned_users = mentions.get("user_ids") if isinstance(mentions, dict) else None
    if body.startswith(command):
        body = body.removeprefix(command)
    elif (
        not isinstance(mentioned_users, list)
        or agent.matrix_user_id not in mentioned_users
    ):
        return None
    acknowledgment = f"--{agent.provider} "
    if not body.startswith(acknowledgment):
        return None
    event_id = event.get("event_id")
    if not isinstance(event_id, str):
        return None
    try:
        return Invocation(
            event_id=event_id,
            room_id=room_id,
            sender=sender,
            prompt=body.removeprefix(acknowledgment).strip(),
            provider=agent.provider,
            thread_root_id=thread_root(content),
            surfaces=draws_surfaces(content),
            file=read_file_request(content),
        )
    except ValueError:
        return None


def answer_relation(job: dict) -> dict:
    """Reply to the request, or to the answer whose button was tapped; inside a thread,
    keep the answer in that thread. Nothing for an event that isn't in the room."""
    if job["event_id"] is None:
        return {}
    reply = {"m.in_reply_to": {"event_id": job.get("reply_to_id") or job["event_id"]}}
    thread_root_id = job.get("thread_root_id")
    if not thread_root_id:
        return reply
    return {
        "rel_type": "m.thread",
        "event_id": thread_root_id,
        "is_falling_back": False,
        **reply,
    }


class Worker:
    def __init__(
        self,
        store: Store,
        redis,
        matrix_http: httpx.AsyncClient,
        homeserver: str,
        secret_dir: Path,
        providers: dict[str, Provider],
        redis_prefix: str = "rimpo",
        tool_workspace: str = "default",
        encryption: Encryption | None = None,
        admins: Callable[[], AbstractSet[str]] = frozenset,
        network: Network | None = None,
        github: GitHub | None = None,
        mcp: McpClient | None = None,
        webhooks: WebhookSettings | None = None,
        calendars: Calendars | None = None,
    ):
        self.store = store
        self.engine = AutonomousToolEngine(store.tool_registry, network=network)
        self.tool_calls = ToolCalls(self, admins)
        # Without a directory of keys, no connection can be used.
        self.connections = Connections(
            store.connections,
            github or GitHub(matrix_http, None),
            mcp or McpClient({}, None),
        )
        self.issues = Issues(self)
        self.readings = Readings(self)
        self.calendars = calendars or Calendars(
            CalendarAccounts(store.calendars, None, matrix_http), matrix_http
        )
        self.calendar_questions = CalendarQuestions(self)
        self.redis = redis
        self.matrix_http = matrix_http
        self.homeserver = homeserver
        self.secret_dir = secret_dir
        self.providers = providers
        self.redis_prefix = redis_prefix
        self.tool_workspace = tool_workspace
        self.encryption = encryption
        # Without a key for their secrets, there are no webhooks.
        self.webhooks = Webhooks(self, webhooks) if webhooks else None
        self.schedules = Schedules(self)
        self.queue_signal = f"{redis_prefix}:executions:available"

    def matrix(self, agent_id: str) -> Matrix:
        token = read_secret(self.secret_dir / f"{agent_id}.token")
        return Matrix(self.matrix_http, self.homeserver, token)

    async def device(self, agent: Agent, matrix: Matrix) -> Device:
        if self.encryption is None:
            raise EncryptionUnavailable("not_configured")
        return await self.encryption.device(agent, matrix)

    async def room_encryption(self, matrix: Matrix, room_id: str) -> dict | None:
        """The room's encryption settings, remembered from then on."""
        records = self.store.encryption
        content = await matrix.encryption(room_id)
        if content is None:
            return await records.remembered_room(room_id)
        settings = room_settings(content)
        await records.remember_room(room_id, settings)
        return settings

    async def announce_work(self):
        async with self.redis.pipeline() as pipeline:
            await (
                pipeline.lpush(self.queue_signal, "ready")
                .ltrim(self.queue_signal, 0, 0)
                .execute()
            )

    async def sync_agent(self, agent: Agent, agent_accounts: set[str]):
        matrix = self.matrix(agent.id)
        if await matrix.whoami() != agent.matrix_user_id:
            log.warning("Matrix identity mismatch for agent %s", agent.id)
            return
        # Without its device the agent does not sync at all: moving the cursor would
        # tell the homeserver to delete room keys nobody has read.
        device = await self.device(agent, matrix) if agent.encryption.enabled else None
        since = await self.store.get_cursor(agent.id)
        result = await matrix.sync(since)
        if device is not None:
            await device.receive(result)
        if since is not None:
            for room_id, room in result.get("rooms", {}).get("join", {}).items():
                if room_id not in agent.rooms:
                    continue
                events = [
                    event
                    for event in room.get("timeline", {}).get("events", [])
                    if isinstance(event, dict)
                ]
                if device is not None:
                    if await self.room_encryption(matrix, room_id) is not None:
                        # A message in the clear could be anyone's here, so it is ignored.
                        for event in events:
                            if self.may_ask(agent, room_id, event, agent_accounts):
                                await self.receive_encrypted(
                                    agent, device, room_id, event, agent_accounts
                                )
                        continue
                elif not await matrix.is_plaintext(room_id):
                    continue
                for event in events:
                    invocation = await self.read_request(
                        agent, matrix, room_id, event, agent_accounts
                    )
                    if invocation:
                        await self.enqueue(agent, invocation)
        if device is not None:
            await self.retry_unreadable(agent, matrix, device, agent_accounts)
            await device.check_owner()
        await self.store.set_cursor(agent.id, result["next_batch"])

    async def enqueue(
        self,
        agent: Agent,
        invocation: Invocation,
        encrypted_event: dict | None = None,
        refused: str | None = None,
    ):
        if (
            invocation.button
            and not refused
            and not await self.first_tap(agent, invocation)
        ):
            return
        if (
            await self.store.enqueue(agent, invocation, encrypted_event, refused)
            and not refused
        ):
            await self.announce_work()

    async def first_tap(self, agent: Agent, invocation: Invocation) -> bool:
        """Whether nobody has tapped this button in a while. The same tap may come again
        if the process stopped before it was queued."""
        key = ":".join(
            (
                f"{self.redis_prefix}:taps:{agent.id}",
                str(invocation.reply_to_id),
                str(invocation.button),
            )
        )
        if await self.redis.set(key, invocation.event_id, nx=True, ex=REPEAT_SECONDS):
            return True
        return await self.redis.get(key) in (
            invocation.event_id,
            invocation.event_id.encode(),
        )

    async def read_request(
        self,
        agent: Agent,
        matrix: Matrix,
        room_id: str,
        event: dict,
        agent_accounts: set[str],
        device: Device | None = None,
    ) -> Invocation | None:
        """What an event asks this agent, if anything. `device` is given for one that came
        encrypted."""
        if event.get("type") != ACTION_EVENT:
            return invocation_from_event(agent, room_id, event, agent_accounts)
        sender = event.get("sender")
        tap = read_tap(event)
        if tap is None or not may_send(agent, room_id, sender, agent_accounts):
            return None
        target = tap.target.event_id
        run = await self.store.published_run(agent.id, room_id, target)
        # The answer's reader agreed to one provider, not to whichever is set now.
        if run is None or run.get("provider") != agent.provider:
            return None
        content = await self.published_content(agent, matrix, room_id, target, device)
        prompt = published_prompt(content, tap, surface_id(run["_id"]))
        if prompt is None:
            return None
        try:
            return Invocation(
                event_id=event.get("event_id"),
                room_id=room_id,
                sender=sender,
                prompt=prompt,
                provider=agent.provider,
                thread_root_id=thread_root(content),
                surfaces=True,
                reply_to_id=target,
                button=tap.ui.action.sourceComponentId,
            )
        except ValidationError:
            return None

    async def published_content(
        self,
        agent: Agent,
        matrix: Matrix,
        room_id: str,
        event_id: str,
        device: Device | None,
    ) -> dict:
        """What this agent's own event says, or nothing if it is not the agent's, was
        deleted or, in an encrypted room, did not come from its own device."""
        event = await matrix.event(room_id, event_id)
        if event is None or event.get("sender") != agent.matrix_user_id:
            return {}
        if device is not None:
            if event.get("type") != "m.room.encrypted":
                return {}
            event = self.sealed_event(room_id, event)
            try:
                event = await device.read(room_id, event, agent.encryption.devices)
            except (Unreadable, Untrusted):
                return {}
        content = event.get("content")
        if event.get("type") != "m.room.message" or not isinstance(content, dict):
            return {}
        return content

    @staticmethod
    def sealed_event(room_id: str, event: dict) -> dict:
        return {
            "room_id": room_id,
            **{name: event[name] for name in EVENT_FIELDS if name in event},
        }

    def may_ask(
        self, agent: Agent, room_id: str, event: dict, agent_accounts: set[str]
    ) -> bool:
        """Whether an encrypted event is worth opening, from what is visible outside."""
        policy = agent.rooms.get(room_id)
        unsigned = event.get("unsigned")
        content = event.get("content")
        return bool(
            policy
            and policy.share_with_provider == agent.provider
            and event.get("type") == "m.room.encrypted"
            and isinstance(event.get("event_id"), str)
            and event.get("sender") in policy.allowed_senders - agent_accounts
            and isinstance(content, dict)
            and isinstance(content.get("ciphertext"), str)
            and isinstance(content.get("session_id"), str)
            # Sent before the agent joined: it never had the key.
            and not (
                isinstance(unsigned, dict)
                and unsigned.get("membership", "join") != "join"
            )
        )

    async def receive_encrypted(
        self,
        agent: Agent,
        device: Device,
        room_id: str,
        event: dict,
        agent_accounts: set[str],
    ) -> bool:
        """Queue a request if the event holds one. False if it cannot be read yet."""
        event = self.sealed_event(room_id, event)
        refused = None
        try:
            opened = await device.read(room_id, event, agent.encryption.devices)
        except Unreadable:
            await self.store.encryption.add_unreadable(agent.id, room_id, event)
            return False
        except Untrusted as error:
            opened, refused = error.event, "untrusted_sender"
        invocation = await self.read_request(
            agent, device.matrix, room_id, opened, agent_accounts, device
        )
        if invocation:
            await self.enqueue(agent, invocation, event, refused)
        return True

    async def retry_unreadable(
        self, agent: Agent, matrix: Matrix, device: Device, agent_accounts: set[str]
    ):
        records = self.store.encryption
        for row in await records.waiting(agent.id):
            room_id, event = row["room_id"], json.loads(row["event"])
            allowed = self.may_ask(agent, room_id, event, agent_accounts)
            if allowed and not await self.receive_encrypted(
                agent, device, room_id, event, agent_accounts
            ):
                if datetime.now(UTC) - row["first_seen"] < UNREADABLE_AFTER:
                    continue
                await self.notify_unreadable(agent, matrix, room_id, event)
            await records.drop_unreadable(row["_id"])

    async def notify_unreadable(
        self, agent: Agent, matrix: Matrix, room_id: str, event: dict
    ):
        """Tell the sender, who otherwise waits for an answer that never comes. The
        event may not have been for the agent, so this says nothing more."""
        sender = event["sender"]
        try:
            if not await self.authorized(
                agent,
                matrix,
                {"room_id": room_id, "sender": sender, "provider": agent.provider},
            ) or not await self.store.encryption.may_notify(agent.id, room_id, sender):
                return
            await self.post(
                agent,
                matrix,
                True,
                room_id,
                "m.room.message",
                f"unreadable-{secrets.token_hex(16)}",
                {
                    "msgtype": "m.notice",
                    "body": UNREADABLE_NOTICE,
                    "m.mentions": {},
                    "m.relates_to": {"m.in_reply_to": {"event_id": event["event_id"]}},
                },
            )
        except (httpx.HTTPError, EncryptionUnavailable) as error:
            log.warning("Notice not sent (%s)", type(error).__name__)

    async def post(
        self,
        agent: Agent,
        matrix: Matrix,
        encrypted_request: bool,
        room_id: str,
        event_type: str,
        transaction_id: str,
        content: dict,
    ) -> str:
        """Send an event, encrypted if the room is. Never falls back to clear text."""
        settings = (
            await self.room_encryption(matrix, room_id)
            if agent.encryption.enabled
            else None
        )
        if settings is None:
            if encrypted_request:
                raise EncryptionUnavailable("room_not_encrypted")
            return await matrix.send(room_id, event_type, transaction_id, content)
        device = await self.device(agent, matrix)
        encrypted = await device.encrypt(
            room_id,
            event_type,
            content,
            await matrix.joined_members(room_id),
            settings,
            agent.encryption.devices,
        )
        return await matrix.send(room_id, "m.room.encrypted", transaction_id, encrypted)

    async def room_served(
        self, agent: Agent, matrix: Matrix, job: dict, plaintext_only: bool
    ) -> bool:
        if not agent.encryption.enabled:
            return not job.get("encrypted") and await matrix.is_plaintext(
                job["room_id"]
            )
        settings = await self.room_encryption(matrix, job["room_id"])
        if settings is None:
            return not job.get("encrypted")
        return not plaintext_only and supported(settings)

    async def authorized(
        self, agent: Agent, matrix: Matrix, job: dict, plaintext_only: bool = False
    ) -> bool:
        if job.get("webhook"):
            return bool(self.webhooks and await self.webhooks.allows(agent, job))
        if job.get("schedule"):
            return await self.schedules.allows(agent, job)
        policy = agent.rooms.get(job["room_id"])
        if (
            not agent.enabled
            or not policy
            or policy.share_with_provider != agent.provider
            or job.get("provider", "openrouter") != agent.provider
            or job["sender"] not in policy.allowed_senders
        ):
            return False
        return (
            not await self.store.is_agent_account(job["sender"])
            and await matrix.whoami() == agent.matrix_user_id
            and await matrix.is_joined(job["room_id"], agent.matrix_user_id)
            and await matrix.is_joined(job["room_id"], job["sender"])
            and await self.room_served(agent, matrix, job, plaintext_only)
        )

    async def reserve(self, agent: Agent) -> bool:
        now = datetime.now(UTC)
        key = f"{self.redis_prefix}:requests:{now.date()}:{agent.matrix_user_id}"
        return bool(
            await self.redis.eval(
                """
                local count = tonumber(redis.call('GET', KEYS[1]) or '0')
                if count >= tonumber(ARGV[1]) then return 0 end
                redis.call('INCR', KEYS[1])
                redis.call('EXPIRE', KEYS[1], 172800)
                return 1
                """,
                1,
                key,
                agent.daily_request_limit,
            )
        )

    async def deliver(
        self,
        post: Callable[..., Awaitable[str]],
        allowed: Callable[[], Awaitable[bool]],
        *event,
    ) -> str:
        """Post to the room, riding out short homeserver failures: the provider has been
        paid by now. Resending is safe because the transaction ID stays the same."""
        for attempt in range(1, DELIVERY_ATTEMPTS + 1):
            try:
                if not await allowed():
                    raise DeliveryDenied
                return await post(*event)
            except httpx.HTTPError as error:
                transient = isinstance(error, httpx.TransportError) or (
                    isinstance(error, httpx.HTTPStatusError)
                    and (
                        error.response.status_code == 429
                        or error.response.status_code >= 500
                    )
                )
                if not transient or attempt == DELIVERY_ATTEMPTS:
                    raise
            await asyncio.sleep(RETRY_DELAY * attempt)
        raise AssertionError("unreachable")

    async def think(
        self,
        agent: Agent,
        run: Run,
        prompt: str,
        authorized: Callable[[], Awaitable[bool]],
    ) -> TurnResult:
        """Get the agent's answer. The caller has reserved the first turn."""
        provider = self.providers[agent.provider]
        options = agent.autonomous_tools
        if options and run.job.get("encrypted"):
            # Sources and examples are stored in the clear and can repeat the request.
            options = options.model_copy(
                update={
                    "auto_create": False,
                    "auto_improve": False,
                    "sharing": "private",
                }
            )

        principal = Principal(
            workspace=self.tool_workspace,
            team=run.job["room_id"],
            user=run.job["sender"],
            agent=agent.matrix_user_id,
        )

        async def complete(instructions: str, prompt: str) -> Completion:
            configured = agent.model_copy(
                update={
                    "system_prompt": f"{agent.system_prompt}\n\n{instructions}",
                }
            )
            return await provider.complete(configured, prompt)

        async def observe(result: TurnResult):
            await self.store.record_usage(
                run.id,
                agent.provider,
                agent.model,
                result.model_dump(exclude={"text", "present"}),
            )

        async def audit(action: str, identifier: str | None, success: bool):
            await self.store.record_tool_call(run.id, action, identifier, success)
            if action in STEP_LABELS and len(run.steps) < MAX_ROOM_STEPS:
                name = await self.step_name(principal, action, identifier)
                label = STEP_LABELS[action] + (f": {name}" if name else "")
                run.steps.append(
                    {
                        "tool": action,
                        "label": label,
                        "status": "done" if success else "failed",
                    }
                )

        # Nobody is there to approve what a run started by an event or a schedule would do,
        # and one that reads for someone is all untrusted text, so these get no tools, notes,
        # connections or other agents: they only answer.
        if (
            options is False
            or not options.enabled
            or not asked_by_person(run.job)
            or run.job.get("reading")
        ):
            run.budget.turns -= 1
            response = await provider.complete(agent, prompt)
            completion = TurnResult.model_validate(response.model_dump())
            run.budget.spend(completion)
            await observe(completion)
            return completion

        first_turn = True

        async def reserve_turn():
            nonlocal first_turn
            if first_turn:
                first_turn = False
                return True
            return await self.reserve(agent)

        return await run_with_tools(
            self.engine,
            principal,
            options,
            prompt,
            complete,
            authorized,
            reserve_turn,
            observe,
            audit,
            run.budget,
            await self.host(agent, run, authorized),
        )

    async def step_name(
        self, principal: Principal, action: str, identifier: str | None
    ) -> str | None:
        """The name of the tool or agent a call was about, never what was asked or returned."""
        if identifier is None or action in (
            "remember",
            "forget",
            "read_connection",
            "query_file",
            "send_file",
            "create_issue",
            "use_connection_tool",
        ):
            return None
        if action == "delegate":
            return await self.store.delegated_agent_name(identifier)
        try:
            tool, number = await self.engine.lookup(principal, identifier)
        except ValueError:
            return None
        return tool.version(number).name

    async def host(
        self, agent: Agent, run: Run, authorized: Callable[[], Awaitable[bool]]
    ) -> Host:
        room_id = run.job["room_id"]
        # Another agent only gets text, so a delegated run is not offered the choice.
        options = {"present": bool(run.job.get("surfaces")) and len(run.chain) == 1}
        if run.file:
            file = run.file
            post = partial(
                post_file,
                self,
                agent,
                self.matrix(agent.id),
                run.job,
                answer_relation(run.job),
                authorized,
            )

            async def send(query, kind: str, name: str) -> dict:
                transaction = f"{run.id}-file{file.sent}"
                return await file.send(query, kind, name, partial(post, transaction))

            options["file"] = HostFile(
                file.description, file.process.describe, file.process.query, send
            )
        if agent.delegates and len(run.chain) < MAX_CHAIN:
            candidates = {
                other.id: other.description
                for other in await self.store.list_agents()
                if other.id in agent.delegates
                and other.id not in run.chain
                and other.enabled
                and other.provider == agent.provider
                and room_id in other.rooms
            }

            async def delegate(target: str, task: str) -> dict:
                return await self.delegate(agent, run, target, task, authorized)

            options |= {"delegates": candidates, "delegate": delegate}
        if agent.room_memory and not run.job.get("encrypted"):
            memory = self.store.memory
            matrix = self.matrix(agent.id)

            async def remember(text: str) -> dict:
                if (
                    agent.encryption.enabled
                    and await self.room_encryption(matrix, room_id) is not None
                ):
                    raise ValueError("notes are off in encrypted rooms")
                note = await memory.remember(agent.id, room_id, run.job["sender"], text)
                return {"saved": note.id}

            async def forget(note_id: str) -> dict:
                if not await memory.forget(agent.id, room_id, note_id):
                    raise ValueError("note unavailable")
                return {"forgotten": note_id}

            notes = await memory.notes(agent.id, room_id)
            options |= {
                "notes": tuple({"id": note.id, "text": note.text} for note in notes),
                "remember": remember,
                "forget": forget,
            }
        connections = tools = ()
        if not run.job.get("encrypted"):
            connections = await self.connections.available(agent.id, room_id)
            tools = await self.connections.available_tools(agent.id, room_id)
        if (self.engine.permissions or connections or tools) and not run.job.get(
            "encrypted"
        ):
            matrix = self.matrix(agent.id)

            async def check_access():
                # Approvals and the audit log store arguments in the clear.
                if not await authorized() or not await self.authorized(
                    agent, matrix, run.job, plaintext_only=True
                ):
                    raise ValueError("this tool is not available here")

            async def invoke(
                tool: Tool, number: int, arguments: dict[str, JsonValue]
            ) -> JsonValue:
                await check_access()
                output = await self.tool_calls.run(
                    agent,
                    room_id,
                    run.job["sender"],
                    tool,
                    number,
                    arguments,
                    relation=answer_relation(run.job),
                )
                run.budget.outside_data = True
                return output

            async def read_connection(
                connection: str, operation: str, arguments: dict[str, JsonValue]
            ) -> dict:
                await check_access()
                result = await self.tool_calls.read_connection(
                    agent,
                    room_id,
                    run.job["sender"],
                    connection,
                    operation,
                    arguments,
                    relation=answer_relation(run.job),
                )
                run.budget.untrusted_read = "a connected service"
                run.budget.outside_data = True
                return result

            async def describe_connection_tool(connection: str, name: str) -> dict:
                await check_access()
                result = await self.connections.describe_tool(
                    agent.id, room_id, connection, name
                )
                run.budget.untrusted_read = "a connected service"
                return result

            async def use_connection_tool(
                connection: str, name: str, arguments: dict[str, JsonValue]
            ) -> dict:
                await check_access()
                left = run.budget.deadline - asyncio.get_running_loop().time()
                if left < CALL_SECONDS + CALL_MARGIN:
                    # Cut short, nobody would know whether it had an effect.
                    raise ValueError("not enough time left for this call")
                result = await self.tool_calls.use_connection_tool(
                    agent,
                    room_id,
                    run.job["sender"],
                    connection,
                    name,
                    arguments,
                    only_approved=run.budget.outside_data,
                    relation=answer_relation(run.job),
                )
                run.budget.untrusted_read = "a connected service"
                run.budget.outside_data = True
                return result

            if tools:
                options |= {
                    "connection_tools": tools,
                    "describe_connection_tool": describe_connection_tool,
                    "use_connection_tool": use_connection_tool,
                }

            async def create_issue(
                connection: str, draft: dict[str, JsonValue]
            ) -> dict:
                await check_access()
                if run.budget.outside_data:
                    raise ValueError("not available after a tool read from the network")
                return await self.issues.propose(
                    agent,
                    room_id,
                    run.job["sender"],
                    connection,
                    draft,
                    relation=answer_relation(run.job),
                )

            if any(item["create_issues"] for item in connections):
                options |= {"create_issue": create_issue}
            if connections:
                options |= {
                    "connections": connections,
                    "read_operations": tuple(
                        operation.usage for operation in OPERATIONS.values()
                    ),
                    "read_connection": read_connection,
                }
            approved = await self.tool_calls.approved(agent, room_id, run.job["sender"])
            fits = len(json.dumps(approved).encode()) <= MAX_APPROVED_BYTES
            options |= {
                "invoke": invoke,
                "tool_hosts": tuple(
                    sorted(
                        item.removeprefix("https://")
                        for item in self.engine.permissions
                    )
                ),
                "approved_calls": tuple(approved) if fits else (),
            }
        return Host(**options)

    async def delegate(
        self,
        agent: Agent,
        run: Run,
        target: str,
        task: str,
        parent_authorized: Callable[[], Awaitable[bool]],
    ) -> dict:
        """Run another agent inside this run, for the same person, room and provider."""
        if target in run.chain:
            raise ValueError("that agent is already working on this request")
        # The parent keeps one turn and some time, or it could not use the answer.
        deadline = run.budget.deadline - DELEGATION_MARGIN
        if run.budget.turns < 2 or asyncio.get_running_loop().time() >= deadline:
            raise ValueError("not enough budget left to delegate")
        child = await self.store.get_agent(target)
        if child is None or target not in agent.delegates:
            raise ValueError("agent unavailable")
        try:
            matrix = self.matrix(child.id)
        except (OSError, ValueError):
            raise ValueError("agent unavailable") from None

        async def authorized():
            # Losing access at any level of the chain stops everything below it.
            return bool(
                await parent_authorized()
                and await self.store.get_agent(child.id) == child
                and await self.authorized(child, matrix, run.job)
            )

        if not await authorized() or child.provider not in self.providers:
            raise ValueError("agent unavailable")
        if not await self.reserve(child):
            raise ValueError("agent reached its daily limit")
        execution_id = secrets.token_hex(32)
        await self.store.start_delegated(
            execution_id,
            child.id,
            parent_id=run.id,
            root_id=run.root_id,
            depth=len(run.chain),
            expires_at=datetime.now(UTC)
            + timedelta(seconds=deadline - asyncio.get_running_loop().time()),
            room_id=run.job["room_id"],
            sender=run.job["sender"],
            event_id=run.job["event_id"],
        )
        nested = Run(
            execution_id,
            run.root_id,
            (*run.chain, child.id),
            run.job,
            run.budget,
            run.steps,
        )
        run.budget.turns -= 1
        run.budget.deadline = deadline
        try:
            async with asyncio.timeout_at(deadline):
                completion = await self.think(child, nested, task, authorized)
            if asyncio.get_running_loop().time() >= deadline:
                raise TimeoutError
        except Exception as error:
            log.warning("Delegated run failed (%s)", type(error).__name__)
            timed_out = isinstance(error, TimeoutError)
            await self.store.finish(execution_id, "expired" if timed_out else "failed")
            raise ValueError("the other agent could not finish") from None
        finally:
            run.budget.turns += 1
            run.budget.deadline = deadline + DELEGATION_MARGIN
        await self.store.finish(execution_id, "completed")
        return {
            "agent": child.id,
            "run_id": execution_id,
            "answer": completion.text[:MAX_DELEGATED_ANSWER],
        }

    async def refuse_file(self, job: dict, post, authorized, code: str):
        """Say why the file was not read. Nothing went to the provider."""
        try:
            await self.deliver(
                post,
                authorized,
                job["room_id"],
                "m.room.message",
                job["_id"],
                refusal_content(code, job, answer_relation(job)),
            )
        except DeliveryDenied:
            await self.store.finish(job["_id"], "delivery_denied")
            return
        except EncryptionUnavailable:
            await self.store.finish(job["_id"], "encryption_failed")
            return
        await self.store.finish(job["_id"], "file_refused", file_refusal=code)

    async def execute(self, job: dict):
        execution_id = job["_id"]
        agent = await self.store.get_agent(job["agent_id"])
        if not agent or not agent.enabled:
            await self.store.finish(execution_id, "denied")
            return
        if datetime.now(UTC) - job["created_at"] > MAX_QUEUE_AGE:
            await self.store.finish(execution_id, "expired")
            return
        matrix = self.matrix(agent.id)
        if not await self.authorized(agent, matrix, job):
            await self.store.finish(execution_id, "denied")
            return
        if agent.provider not in self.providers:
            await self.store.finish(execution_id, "provider_unavailable")
            return
        encrypted_event = job.get("encrypted_event")
        device = None
        try:
            # Before anything leaves for the provider, make sure an answer can be sent.
            if (
                agent.encryption.enabled
                and await self.room_encryption(matrix, job["room_id"]) is not None
            ):
                device = await self.device(agent, matrix)
                if encrypted_event:
                    opened = await device.read(
                        job["room_id"],
                        json.loads(encrypted_event),
                        agent.encryption.devices,
                    )
                    invocation = await self.read_request(
                        agent, matrix, job["room_id"], opened, set(), device
                    )
                    if invocation is None:
                        await self.store.finish(execution_id, "denied")
                        return
                    job = {**job, **invocation.model_dump(include={"prompt", "file"})}
        except EncryptionUnavailable:
            await self.store.finish(execution_id, "encryption_unavailable")
            return
        except Unreadable:
            await self.store.finish(execution_id, "undecryptable")
            return
        except Untrusted:
            await self.store.finish(execution_id, "untrusted_sender")
            return

        async def authorized():
            current = await self.store.get_agent(agent.id)
            return bool(current == agent and await self.authorized(agent, matrix, job))

        if not await self.reserve(agent):
            await self.store.finish(execution_id, "rate_limited")
            return
        post = partial(self.post, agent, matrix, bool(job.get("encrypted")))
        file = None
        if job.get("file"):
            try:
                file = await SharedFile.open(self, agent, matrix, job, device)
            except FileRefused as error:
                await self.refuse_file(job, post, authorized, error.code)
                return
        run = Run(execution_id, execution_id, (agent.id,), job, Budget(), file=file)
        if file:
            # Its description is already part of the first turn.
            run.budget.untrusted_read = "a file"
            run.budget.outside_data = True
        try:
            completion = await self.think(
                agent,
                run,
                job["prompt"],
                authorized,
            )
        finally:
            if file:
                await file.close()
        if run.steps:
            try:
                await self.deliver(
                    post,
                    authorized,
                    job["room_id"],
                    "m.room.message",
                    f"{execution_id}-steps",
                    steps_content(run.steps, answer_relation(job)),
                )
            except Exception as error:
                # The answer matters more, and it checks access again.
                log.warning("Steps not posted (%s)", type(error).__name__)
        origin = ""
        if job.get("webhook") and job["event_id"] is None:
            origin = f"Started by the webhook {job['webhook_name']}. "
        if job.get("schedule"):
            origin = (
                TEXTS[job["schedule_language"]].started_by.format(
                    name=job["schedule_name"]
                )
                + " "
            )
        surface = {}
        if completion.present and job.get("surfaces"):
            surface[UI_KEY] = completion.present.surface(surface_id(execution_id))
        try:
            fallback_id = await self.deliver(
                post,
                authorized,
                job["room_id"],
                "m.room.message",
                execution_id,
                {
                    "msgtype": "m.notice",
                    "body": f"{completion.text}\n\n{origin}AI · {PROVIDER_NAMES[agent.provider]} ({agent.model}).",
                    "m.mentions": {},
                    **related(answer_relation(job)),
                    **surface,
                },
            )
        except DeliveryDenied:
            await self.store.finish(execution_id, "delivery_denied")
            return
        except EncryptionUnavailable as error:
            log.warning("Answer not sent, encryption failed (%s)", error.state)
            await self.store.finish(execution_id, "encryption_failed")
            return
        await self.store.record_answer(execution_id, fallback_id)
        report = Report(
            execution_id=execution_id, model=agent.model, provider=agent.provider
        ).model_dump()
        report["m.relates_to"] = {"rel_type": "m.reference", "event_id": fallback_id}
        try:
            await self.deliver(
                post,
                authorized,
                job["room_id"],
                REPORT_EVENT,
                f"{execution_id}-report",
                report,
            )
        except Exception as error:
            log.warning("Report publication failed (%s)", type(error).__name__)
            await self.store.finish(
                execution_id, "report_failed", result_event_id=fallback_id
            )
            return
        await self.store.finish(execution_id, "completed", result_event_id=fallback_id)

    async def release_devices(self, agents: list[Agent]):
        """Close the devices of agents that no longer use one."""
        if self.encryption is not None:
            wanted = {a.id for a in agents if a.enabled and a.encryption.enabled}
            for agent_id in self.encryption.devices.keys() - wanted:
                await self.encryption.release(agent_id)

    async def sync_loop(self):
        while True:
            try:
                agents = await self.store.list_agents()
                accounts = {agent.matrix_user_id for agent in agents}
                await self.release_devices(agents)
                for agent in agents:
                    if agent.enabled:
                        try:
                            await self.sync_agent(agent, accounts)
                        except EncryptionUnavailable as error:
                            # Reported once, where the state changes.
                            log.debug("No device for %s (%s)", agent.id, error.state)
                        except Exception as error:
                            log.warning(
                                "Sync failed for %s (%s)",
                                agent.id,
                                type(error).__name__,
                            )
            except Exception as error:
                log.warning("Could not load agents (%s)", type(error).__name__)
            await asyncio.sleep(2)

    async def execution_loop(self):
        while True:
            try:
                job = await self.store.claim()
                if job is None:
                    await self.redis.blpop(self.queue_signal, timeout=2)
                    continue
                try:
                    await self.execute(job)
                except Exception as error:
                    log.warning("Execution failed (%s)", type(error).__name__)
                    await self.store.finish(job["_id"], "failed")
            except Exception as error:
                log.warning("Queue unavailable (%s)", type(error).__name__)
                await asyncio.sleep(2)

    async def run(self):
        try:
            async with asyncio.TaskGroup() as group:
                group.create_task(self.sync_loop())
                group.create_task(self.execution_loop())
                group.create_task(self.issues.run())
                group.create_task(self.schedules.run())
        finally:
            if self.encryption is not None:
                await self.encryption.close()
