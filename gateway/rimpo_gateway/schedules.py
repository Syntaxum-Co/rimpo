"""Agents that run at chosen times, without anyone asking. See SCHEDULES.md."""

import asyncio
import logging
import secrets
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from typing import TYPE_CHECKING
from zoneinfo import ZoneInfo

import httpx
from pymongo.errors import DuplicateKeyError

from .encryption import EncryptionUnavailable, supported
from .integrations import Matrix
from .models import MAX_QUEUE_AGE, Agent
from .schedule_records import NewSchedule, Schedule, ScheduleProblem, ScheduleRecords
from .schedule_texts import TEXTS
from .standup import Standups
from .unattended import Refused, access

if TYPE_CHECKING:
    from .worker import Worker

log = logging.getLogger(__name__)

MAX_SCHEDULES = 100
# How late a run may start, after a restart for example. A later one is skipped.
GRACE = timedelta(minutes=15)
# Far longer than a run takes. After that the process that had it is gone.
ABANDONED_AFTER = timedelta(minutes=30)
# How long to keep trying to tell the owner that a schedule was paused.
TELL_FOR = timedelta(hours=1)
# Rooms of an agent that are looked at for a conversation with the owner.
MAX_ROOMS = 200
CHECK_SECONDS = 5

UNFINISHED = ["queued", "processing", "asking", "collecting"]
PROBLEMS: dict[str, ScheduleProblem] = {
    "rate_limited": "daily_limit",
    "provider_unavailable": "provider_unavailable",
    # Without a reason of its own, it was refused before anything else was looked at.
    "denied": "agent_off",
}


def result(run: dict) -> ScheduleProblem | None:
    """What a finished run came to."""
    if run["status"] in ("completed", "report_failed"):
        return None
    return run.get("problem") or PROBLEMS.get(run["status"], "failed")


def transient(error: Exception) -> bool:
    return isinstance(error, httpx.TransportError) or (
        isinstance(error, httpx.HTTPStatusError)
        and (error.response.status_code == 429 or error.response.status_code >= 500)
    )


class Schedules:
    def __init__(self, worker: "Worker"):
        self.worker = worker
        self.standups = Standups(self)

    @property
    def records(self) -> ScheduleRecords:
        return self.worker.store.schedules

    def now(self) -> datetime:
        return datetime.now(UTC)

    # Administration

    async def create(self, new: NewSchedule, created_by: str) -> Schedule:
        await self.access(new)
        now = self.now()
        schedule = Schedule(
            **new.model_dump(),
            id=secrets.token_hex(16),
            created_at=now,
            created_by=created_by,
            next_at=new.next_after(now),
        )
        await self.records.add(schedule)
        return schedule

    async def resume(self, schedule: Schedule) -> Schedule | None:
        # Whoever resumes it learns at once if what paused it is still there.
        await self.access(schedule)
        return await self.records.resume(schedule, self.now())

    async def access(self, schedule: NewSchedule) -> tuple[Agent, Matrix]:
        return await access(
            self.worker, schedule.agent_id, schedule.room_id, starts=True
        )

    async def allows(self, agent: Agent, job: dict) -> bool:
        """Whether a run may go on, checked as often as one that a person asked for."""
        schedule = await self.records.get(job["schedule"])
        if schedule is None or schedule.paused_at or schedule.agent_id != agent.id:
            return False
        try:
            await self.access(schedule)
        except Refused as refusal:
            await self.records.runs.update_one(
                {"_id": job["_id"]}, {"$set": {"problem": refusal.problem}}
            )
            return False
        return True

    # Starting what is due

    async def start(self, schedule: Schedule):
        """Every process may try. The run's ID is the same for all of them, and is there
        before the schedule moves on, so a run is neither repeated nor lost."""
        now, due = self.now(), schedule.next_at
        if now - due > GRACE:
            await self.records.move_on(schedule, now, problem="missed")
            return
        agent = await self.worker.store.get_agent(schedule.agent_id)
        created_at = datetime.now(UTC)
        run = {
            "_id": sha256(f"{schedule.id}\0{due.isoformat()}".encode()).hexdigest(),
            "agent_id": schedule.agent_id,
            "created_at": created_at,
            "room_id": schedule.room_id,
            # Not a person: such a run has no tools and nothing to approve.
            "sender": f"schedule:{schedule.id}",
            "schedule": schedule.id,
            "schedule_name": schedule.name,
            "schedule_language": schedule.language,
            "schedule_open": True,
            "event_id": None,
        }
        if agent:
            run["provider"] = agent.provider
        if schedule.does == "standup":
            run |= {"status": "asking", "standup": {"due": due, "wake_at": now}}
        else:
            local = due.astimezone(ZoneInfo(schedule.time_zone))
            run |= {
                "status": "queued",
                "pending_until": created_at + MAX_QUEUE_AGE,
                "prompt": f"{schedule.instructions}\n\nIt is {local:%A, %Y-%m-%d, %H:%M} "
                f"({schedule.time_zone}).",
            }
        try:
            await self.records.runs.insert_one(run)
        except DuplicateKeyError:
            pass
        else:
            if schedule.does == "run":
                await self.worker.announce_work()
        await self.records.move_on(schedule, now)

    # Results

    async def count_results(self):
        now = self.now()
        abandoned = {
            "status": "processing",
            "updated_at": {"$lte": datetime.now(UTC) - ABANDONED_AFTER},
        }
        runs = self.records.runs.find(
            {
                "schedule_open": True,
                "$or": [{"status": {"$nin": UNFINISHED}}, abandoned],
            }
        )
        async for run in runs.sort("created_at", 1):
            await self.records.count(run, result(run), now)

    async def tell_owners(self):
        while schedule := await self.records.claim_untold(self.now()):
            try:
                await self.tell_owner(schedule)
            except (
                httpx.HTTPError,
                EncryptionUnavailable,
                OSError,
                ValueError,
            ) as error:
                log.warning("Owner of a schedule not told (%s)", type(error).__name__)
                assert schedule.paused_at
                if transient(error) and self.now() - schedule.paused_at < TELL_FOR:
                    continue
            await self.records.told(schedule.id)

    async def tell_owner(self, schedule: Schedule):
        """One message with the schedule's name, and never the reason, the instructions or
        an answer: others may read it too."""
        agent = await self.worker.store.get_agent(schedule.agent_id)
        owner = schedule.created_by
        if agent is None or not agent.enabled or not owner.startswith("@"):
            return
        matrix = self.worker.matrix(agent.id)
        if await matrix.whoami() != agent.matrix_user_id:
            return
        room_id = await self.room_with(agent, matrix, owner, schedule.room_id)
        if room_id is None:
            return
        assert schedule.paused_at
        await self.worker.post(
            agent,
            matrix,
            False,
            room_id,
            "m.room.message",
            f"paused-{schedule.id}-{int(schedule.paused_at.timestamp())}",
            {
                # Not a notice: those don't notify the person who is mentioned.
                "msgtype": "m.text",
                "body": TEXTS[schedule.language].paused.format(
                    owner=owner,
                    name=schedule.name,
                    count=schedule.failures,
                    agent=agent.name,
                ),
                "m.mentions": {"user_ids": [owner]},
            },
        )

    async def room_with(
        self, agent: Agent, matrix: Matrix, owner: str, room_id: str
    ) -> str | None:
        """Where the agent can write to the owner: a conversation of the two if there is one,
        or the schedule's room. Never a new room, nor another one with more people."""

        async def writable(room: str) -> bool:
            settings = await self.worker.room_encryption(matrix, room)
            return settings is None or (
                agent.encryption.enabled and supported(settings)
            )

        rooms = await matrix.joined_rooms()
        for room in sorted(rooms - {room_id})[:MAX_ROOMS]:
            if await matrix.joined_members(room) == {
                agent.matrix_user_id,
                owner,
            } and await writable(room):
                return room
        if (
            room_id in rooms
            and await matrix.is_joined(room_id, owner)
            and await writable(room_id)
        ):
            return room_id
        return None

    # In the background

    async def tick(self):
        for schedule in await self.records.due(self.now()):
            try:
                await self.start(schedule)
            except Exception as error:
                log.warning(
                    "Schedule %s not started (%s)", schedule.id, type(error).__name__
                )
        await self.count_results()
        await self.tell_owners()

    async def clock_loop(self):
        while True:
            try:
                await self.tick()
            except Exception as error:
                log.warning("Schedules unavailable (%s)", type(error).__name__)
            await asyncio.sleep(CHECK_SECONDS)

    async def standup_loop(self):
        while True:
            try:
                if await self.standups.step():
                    continue
            except Exception as error:
                log.warning("Standups unavailable (%s)", type(error).__name__)
            await asyncio.sleep(CHECK_SECONDS)

    async def run(self):
        # Apart, so that a slow summary doesn't make other schedules late.
        async with asyncio.TaskGroup() as group:
            group.create_task(self.clock_loop())
            group.create_task(self.standup_loop())
