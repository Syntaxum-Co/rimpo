"""Reading for one person: what they missed in a room, or a transcript's tasks.

First the Gateway says what would go to the provider. The person confirms exactly that, and
gets the answer in the response. Nothing is posted in the room."""

import asyncio
import json
import logging
import secrets
from datetime import date
from hashlib import sha256
from typing import TYPE_CHECKING, Literal

import httpx
from pydantic import BaseModel

from ..autonomous_tools.loop import Budget
from ..encryption import Device, EncryptionUnavailable
from ..integrations import Matrix
from ..models import Agent, ProviderId
from .answers import (
    SUMMARY,
    TASKS,
    Point,
    Proposal,
    Unusable,
    read_points,
    read_proposals,
)
from .messages import Missed, read_missed
from .records import Confirmation
from .transcripts import MAX_TRANSCRIPT_CHARACTERS, one_line, read_transcript

if TYPE_CHECKING:
    from ..worker import Worker

log = logging.getLogger(__name__)

# Less than the minute a web proxy waits for an answer.
ANSWER_SECONDS = 45
AT_ONCE = 4


class Refused(Exception):
    def __init__(self, status: int, problem: str):
        super().__init__(problem)
        self.status = status
        self.problem = problem


class Preview(BaseModel):
    """What the person is asked to confirm."""

    version: Literal[1] = 1
    # None if there is nothing to send.
    id: str | None
    provider: ProviderId


class MissedPreview(Preview):
    messages: int
    first_ts: int | None
    last_ts: int | None
    limited: bool
    left_out: int
    cut: int


class TranscriptPreview(Preview):
    lines: int
    characters: int


class Answer(BaseModel):
    version: Literal[1] = 1
    provider: ProviderId
    model: str
    # Left out because they named nothing that was sent.
    unsourced: int


class Summary(Answer):
    messages: int
    points: list[Point]


class Proposals(Answer):
    tasks: list[Proposal]


def shown_names(members: dict[str, str | None], users: set[str]) -> dict[str, str]:
    """A name for each user, with the address where two would be the same."""
    names = {
        user: one_line(members.get(user) or "")[:80] or user[1:].partition(":")[0]
        for user in users | members.keys()
    }
    taken = [name.casefold() for name in names.values()]
    return {
        user: name if taken.count(name.casefold()) == 1 else f"{name} ({user})"
        for user, name in names.items()
    }


class Readings:
    def __init__(self, worker: "Worker"):
        self.worker = worker
        self.slots = asyncio.Semaphore(AT_ONCE)
        # Who is having messages counted, which reads a lot of history.
        self.counting: set[str] = set()

    async def open(
        self, room_id: str, identity: str, matrix_user_id: str
    ) -> tuple[Agent, Matrix, dict, Device | None]:
        """The agent, if this person may call it in this room: the checks of a message."""
        agent = next(
            (
                agent
                for agent in await self.worker.store.list_agents()
                if agent.matrix_user_id == matrix_user_id
            ),
            None,
        )
        if agent is None or not agent.enabled or room_id not in agent.rooms:
            raise Refused(403, "agent not available in this room")
        try:
            matrix = self.worker.matrix(agent.id)
        except (OSError, ValueError):
            raise Refused(403, "agent not available in this room") from None
        settings = None
        if agent.encryption.enabled:
            settings = await self.worker.room_encryption(matrix, room_id)
        job = {
            "room_id": room_id,
            "sender": identity,
            "provider": agent.provider,
            "encrypted": settings is not None,
            "reading": True,
        }
        if (
            agent.provider not in self.worker.providers
            or not await self.worker.authorized(agent, matrix, job)
        ):
            raise Refused(403, "agent not available in this room")
        device = None
        if settings is not None:
            try:
                device = await self.worker.device(agent, matrix)
            except EncryptionUnavailable:
                raise Refused(403, "agent not available in this room") from None
        return agent, matrix, job, device

    async def preview_missed(
        self,
        reader: Matrix,
        identity: str,
        room_id: str,
        matrix_user_id: str,
        since: str,
    ) -> MissedPreview:
        agent, matrix, _, device = await self.open(room_id, identity, matrix_user_id)
        if await reader.event(room_id, since) is None:
            raise Refused(422, "unknown position")
        if identity in self.counting or len(self.counting) >= AT_ONCE:
            raise Refused(503, "too many at once")
        self.counting.add(identity)
        try:
            missed = await self.read(agent, matrix, reader, room_id, since, device)
        finally:
            self.counting.discard(identity)
        messages = missed.messages
        identifier = None
        if messages:
            identifier = await self.remember(
                agent,
                kind="missed",
                identity=identity,
                room_id=room_id,
                since=since,
                start=missed.start,
                event_ids=[message.event_id for message in messages],
            )
        return MissedPreview(
            id=identifier,
            provider=agent.provider,
            messages=len(messages),
            first_ts=messages[0].ts if messages else None,
            last_ts=messages[-1].ts if messages else None,
            limited=missed.limited,
            left_out=missed.left_out,
            cut=missed.cut,
        )

    async def preview_transcript(
        self, identity: str, room_id: str, matrix_user_id: str, text: str, day: date
    ) -> TranscriptPreview:
        agent, _, _, _ = await self.open(room_id, identity, matrix_user_id)
        lines = self.lines(text)
        return TranscriptPreview(
            id=await self.remember(
                agent,
                kind="transcript",
                identity=identity,
                room_id=room_id,
                digest=sha256(text.encode()).hexdigest(),
                day=day,
            ),
            provider=agent.provider,
            lines=len(lines),
            characters=sum(map(len, lines)),
        )

    @staticmethod
    def lines(text: str) -> list[str]:
        lines = read_transcript(text)
        if not lines:
            raise Refused(422, "nothing to read")
        if sum(map(len, lines)) > MAX_TRANSCRIPT_CHARACTERS:
            raise Refused(413, "the transcript is too long")
        return lines

    async def read(
        self, agent, matrix, reader, room_id, since, device, start=None
    ) -> Missed:
        try:
            return await read_missed(
                agent, matrix, reader, room_id, since, device, start
            )
        except EncryptionUnavailable:
            raise Refused(403, "agent not available in this room") from None

    async def remember(self, agent: Agent, **what) -> str:
        identifier = secrets.token_hex(32)
        await self.worker.store.readings.add(
            identifier,
            Confirmation(
                agent_id=agent.id, provider=agent.provider, model=agent.model, **what
            ),
        )
        return identifier

    async def send(
        self,
        reader: Matrix,
        identity: str,
        room_id: str,
        identifier: str,
        language: str,
        text: str | None,
    ) -> Summary | Proposals:
        """Send what was confirmed, and nothing else."""
        worker = self.worker
        confirmed = await worker.store.readings.take(identifier, identity, room_id)
        if confirmed is None or confirmed.kind == "calendar":
            raise Refused(404, "nothing to confirm")
        agent = await worker.store.get_agent(confirmed.agent_id)
        if agent is None:
            raise Refused(403, "agent not available in this room")
        if (agent.provider, agent.model) != (confirmed.provider, confirmed.model):
            raise Refused(409, "the agent changed")
        agent, matrix, job, device = await self.open(
            room_id, identity, agent.matrix_user_id
        )
        members = await matrix.member_names(room_id)

        if confirmed.kind == "missed":
            missed = await self.read(
                agent,
                matrix,
                reader,
                room_id,
                confirmed.since,
                device,
                confirmed.start,
            )
            counted = set(confirmed.event_ids)
            messages = [m for m in missed.messages if m.event_id in counted]
            if not messages:
                raise Refused(422, "nothing to read")
            names = shown_names(members, {m.sender for m in messages} | {identity})
            points, unsourced = await self.ask(
                agent,
                matrix,
                job,
                f"{SUMMARY}{language}.",
                {
                    "reader": names[identity],
                    "messages": [
                        {"n": n, "who": names[m.sender], "text": m.text}
                        for n, m in enumerate(messages, 1)
                    ],
                },
                lambda said: read_points(said, messages),
            )
            return Summary(
                provider=agent.provider,
                model=agent.model,
                unsourced=unsourced,
                messages=len(messages),
                points=points,
            )

        if (
            text is None
            or confirmed.day is None
            or sha256(text.encode()).hexdigest() != confirmed.digest
        ):
            raise Refused(409, "not what was confirmed")
        day = confirmed.day
        lines = self.lines(text)
        agents = {a.matrix_user_id for a in await worker.store.list_agents()}
        people = {
            user: one_line(name or "") or user[1:].partition(":")[0]
            for user, name in members.items()
            if user not in agents
        }
        tasks, unsourced = await self.ask(
            agent,
            matrix,
            job,
            TASKS,
            {
                "day": f"{day.isoformat()} ({day:%A})",
                "lines": [{"n": n, "text": line} for n, line in enumerate(lines, 1)],
            },
            lambda said: read_proposals(said, lines, people, day),
        )
        return Proposals(
            provider=agent.provider, model=agent.model, unsourced=unsourced, tasks=tasks
        )

    async def ask(self, agent, matrix, job, instructions, material, read):
        """One turn without tools, with the agent's limits and history of its own."""
        # The worker imports this module.
        from ..worker import Run

        worker = self.worker

        async def authorized() -> bool:
            current = await worker.store.get_agent(agent.id)
            return bool(
                current == agent and await worker.authorized(agent, matrix, job)
            )

        if self.slots.locked():
            raise Refused(503, "too many at once")
        async with self.slots:
            if not await authorized():
                raise Refused(403, "agent not available in this room")
            if not await worker.reserve(agent):
                raise Refused(429, "daily limit reached")
            execution_id = secrets.token_hex(32)
            await worker.store.start_delegated(
                execution_id,
                agent.id,
                room_id=job["room_id"],
                sender=job["sender"],
                event_id=None,
                reading=True,
            )
            status = "failed"
            try:
                run = Run(execution_id, execution_id, (agent.id,), job, Budget())
                asked = agent.model_copy(
                    update={"system_prompt": f"{agent.system_prompt}\n\n{instructions}"}
                )
                async with asyncio.timeout(ANSWER_SECONDS):
                    completion = await worker.think(
                        asked,
                        run,
                        json.dumps(material, ensure_ascii=False),
                        authorized,
                    )
                result = read(completion.text)
                # Access can end while the provider works.
                if not await authorized():
                    status = "delivery_denied"
                    raise Refused(403, "agent not available in this room")
                status = "completed"
                return result
            except Unusable:
                raise Refused(502, "the answer could not be used") from None
            except TimeoutError:
                status = "expired"
                raise Refused(502, "the provider did not answer") from None
            except (httpx.HTTPError, ValueError, KeyError) as error:
                log.warning("Reading failed (%s)", type(error).__name__)
                raise Refused(502, "the provider did not answer") from None
            finally:
                await worker.store.finish(execution_id, status)
