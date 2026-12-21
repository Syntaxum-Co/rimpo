import asyncio
import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from pathlib import Path

import httpx
from pydantic import ValidationError

from .autonomous_tools import AutonomousToolEngine, Principal
from .autonomous_tools.loop import TurnResult, run_with_tools
from .integrations import REPORT_EVENT, Matrix, Provider, read_secret
from .models import MAX_QUEUE_AGE, PROVIDER_NAMES, Agent, Completion, Invocation, Report
from .storage import Store

log = logging.getLogger(__name__)

DELIVERY_ATTEMPTS = 3
RETRY_DELAY = 2


class DeliveryDenied(Exception):
    pass


def invocation_from_event(
    agent: Agent, room_id: str, event: dict, agent_accounts: set[str]
) -> Invocation | None:
    sender = event.get("sender")
    policy = agent.rooms.get(room_id)
    if (
        not policy
        or policy.share_with_provider != agent.provider
        or not isinstance(sender, str)
        or sender in agent_accounts
        or sender not in policy.allowed_senders
    ):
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
    thread_root_id = (
        relation.get("event_id")
        if isinstance(relation, dict) and relation.get("rel_type") == "m.thread"
        else None
    )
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
            thread_root_id=thread_root_id,
        )
    except ValidationError:
        return None


def answer_relation(job: dict) -> dict:
    """Reply to the request; inside a thread, keep the answer in that thread."""
    reply = {"m.in_reply_to": {"event_id": job["event_id"]}}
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
    ):
        self.store = store
        self.redis = redis
        self.matrix_http = matrix_http
        self.homeserver = homeserver
        self.secret_dir = secret_dir
        self.providers = providers
        self.redis_prefix = redis_prefix
        self.tool_workspace = tool_workspace
        self.queue_signal = f"{redis_prefix}:executions:available"

    def matrix(self, agent_id: str) -> Matrix:
        token = read_secret(self.secret_dir / f"{agent_id}.token")
        return Matrix(self.matrix_http, self.homeserver, token)

    async def sync_agent(self, agent: Agent, agent_accounts: set[str]):
        matrix = self.matrix(agent.id)
        if await matrix.whoami() != agent.matrix_user_id:
            log.warning("Matrix identity mismatch for agent %s", agent.id)
            return
        since = await self.store.get_cursor(agent.id)
        result = await matrix.sync(since)
        if since is not None:
            for room_id, room in result.get("rooms", {}).get("join", {}).items():
                if room_id not in agent.rooms or not await matrix.is_plaintext(room_id):
                    continue
                for event in room.get("timeline", {}).get("events", []):
                    if not isinstance(event, dict):
                        continue
                    invocation = invocation_from_event(
                        agent, room_id, event, agent_accounts
                    )
                    if invocation and await self.store.enqueue(agent, invocation):
                        async with self.redis.pipeline() as pipeline:
                            await (
                                pipeline.lpush(self.queue_signal, "ready")
                                .ltrim(self.queue_signal, 0, 0)
                                .execute()
                            )
        await self.store.set_cursor(agent.id, result["next_batch"])

    async def authorized(self, agent: Agent, matrix: Matrix, job: dict) -> bool:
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
            and await matrix.is_plaintext(job["room_id"])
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
        matrix: Matrix,
        allowed: Callable[[], Awaitable[bool]],
        *event,
    ) -> str:
        """Post to the room, riding out short homeserver failures: the provider has been
        paid by now. Resending is safe because the transaction ID stays the same."""
        for attempt in range(1, DELIVERY_ATTEMPTS + 1):
            try:
                if not await allowed():
                    raise DeliveryDenied
                return await matrix.send(*event)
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
        provider = self.providers.get(agent.provider)
        if not provider:
            await self.store.finish(execution_id, "provider_unavailable")
            return
        options = agent.autonomous_tools

        async def reserve():
            return await self.reserve(agent)

        async def authorized():
            current = await self.store.get_agent(agent.id)
            return bool(current == agent and await self.authorized(agent, matrix, job))

        async def complete(instructions: str, prompt: str) -> Completion:
            configured = agent.model_copy(
                update={
                    "system_prompt": f"{agent.system_prompt}\n\n{instructions}",
                }
            )
            return await provider.complete(configured, prompt)

        async def observe(result: TurnResult):
            await self.store.record_usage(
                execution_id,
                agent.provider,
                agent.model,
                result.model_dump(exclude={"text"}),
            )

        async def audit(action: str, identifier: str | None, success: bool):
            await self.store.record_tool_call(execution_id, action, identifier, success)

        if not await reserve():
            await self.store.finish(execution_id, "rate_limited")
            return
        if options is not False and options.enabled:
            first_turn = True

            async def reserve_turn():
                nonlocal first_turn
                if first_turn:
                    first_turn = False
                    return True
                return await reserve()

            completion = await run_with_tools(
                AutonomousToolEngine(self.store.tool_registry),
                Principal(
                    workspace=self.tool_workspace,
                    team=job["room_id"],
                    user=job["sender"],
                    agent=agent.matrix_user_id,
                ),
                options,
                job["prompt"],
                complete,
                authorized,
                reserve_turn,
                observe,
                audit,
            )
        else:
            response = await provider.complete(agent, job["prompt"])
            completion = TurnResult.model_validate(response.model_dump())
            await observe(completion)
        try:
            fallback_id = await self.deliver(
                matrix,
                authorized,
                job["room_id"],
                "m.room.message",
                execution_id,
                {
                    "msgtype": "m.notice",
                    "body": f"{completion.text}\n\nGerado com {PROVIDER_NAMES[agent.provider]} ({agent.model}).",
                    "m.mentions": {},
                    "m.relates_to": answer_relation(job),
                },
            )
        except DeliveryDenied:
            await self.store.finish(execution_id, "delivery_denied")
            return
        report = Report(
            execution_id=execution_id, model=agent.model, provider=agent.provider
        ).model_dump()
        report["m.relates_to"] = {"rel_type": "m.reference", "event_id": fallback_id}
        try:
            await self.deliver(
                matrix,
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

    async def sync_loop(self):
        while True:
            try:
                agents = await self.store.list_agents()
                accounts = {agent.matrix_user_id for agent in agents}
                for agent in agents:
                    if agent.enabled:
                        try:
                            await self.sync_agent(agent, accounts)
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
        async with asyncio.TaskGroup() as group:
            group.create_task(self.sync_loop())
            group.create_task(self.execution_loop())
