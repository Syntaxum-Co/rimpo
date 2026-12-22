import asyncio
import logging
import secrets
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
from pydantic import ValidationError

from .autonomous_tools import AutonomousToolEngine, Principal
from .autonomous_tools.loop import Budget, Host, TurnResult, run_with_tools
from .integrations import REPORT_EVENT, Matrix, Provider, read_secret
from .models import MAX_QUEUE_AGE, PROVIDER_NAMES, Agent, Completion, Invocation, Report
from .storage import Store

log = logging.getLogger(__name__)

# Agents in one chain, counting the one that was asked.
MAX_CHAIN = 3
DELEGATION_MARGIN = 10
MAX_DELEGATED_ANSWER = 4000
DELIVERY_ATTEMPTS = 3
RETRY_DELAY = 2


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
                result.model_dump(exclude={"text"}),
            )

        async def audit(action: str, identifier: str | None, success: bool):
            await self.store.record_tool_call(run.id, action, identifier, success)

        if options is False or not options.enabled:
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
            AutonomousToolEngine(self.store.tool_registry),
            Principal(
                workspace=self.tool_workspace,
                team=run.job["room_id"],
                user=run.job["sender"],
                agent=agent.matrix_user_id,
            ),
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

    async def host(
        self, agent: Agent, run: Run, authorized: Callable[[], Awaitable[bool]]
    ) -> Host:
        room_id = run.job["room_id"]
        options = {}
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
        if agent.room_memory:
            memory = self.store.memory

            async def remember(text: str) -> dict:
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
            execution_id, run.root_id, (*run.chain, child.id), run.job, run.budget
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

        async def authorized():
            current = await self.store.get_agent(agent.id)
            return bool(current == agent and await self.authorized(agent, matrix, job))

        if not await self.reserve(agent):
            await self.store.finish(execution_id, "rate_limited")
            return
        completion = await self.think(
            agent,
            Run(execution_id, execution_id, (agent.id,), job, Budget()),
            job["prompt"],
            authorized,
        )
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
