"""Schedules in MongoDB: what an administrator chose, and what came of the last runs."""

from datetime import datetime, time, timedelta
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)
from pymongo import ReturnDocument

from .events import one_line
from .models import AgentId, MatrixId, RoomId
from .schedule_texts import Language
from .schedule_times import DAYS, Day, known_zone, next_after
from .unattended import Problem
from .visible_text import visible

# Failures in a row that pause a schedule.
PAUSE_AFTER = 3
# People one standup can ask.
MAX_PEOPLE = 50
# For one try at telling the owner. After that the process that had it is gone.
TELL_AGAIN = timedelta(minutes=2)

# What came of the last run, when that isn't an answer.
ScheduleProblem = (
    Problem
    | Literal[
        "daily_limit",
        # The Gateway wasn't running at the time.
        "missed",
        "nobody_to_ask",
        "too_many_people",
        # The provider or the homeserver gave an error, or the run was cut short.
        "failed",
    ]
)


def in_order(days: list[Day]) -> list[Day]:
    return [day for day in DAYS if day in days]


Prose = Annotated[str, AfterValidator(lambda text: visible(text).strip())]


class NewSchedule(BaseModel):
    """What an administrator decides. None of it changes later."""

    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, AfterValidator(one_line), Field(max_length=60)]
    room_id: RoomId
    agent_id: AgentId
    does: Literal["run", "standup"]
    days: Annotated[
        list[Day], Field(min_length=1, max_length=7), AfterValidator(in_order)
    ]
    time: Annotated[str, StringConstraints(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")]
    time_zone: Annotated[str, AfterValidator(known_zone)]
    # Of what the Gateway itself writes in the room, not of what the agent writes.
    language: Language = "en"
    # For a run: what the agent should do.
    instructions: Prose = Field(default="", max_length=1000)
    # For a standup: what is asked, whom (nobody named: everyone in the room), and for how
    # long answers count.
    question: Prose = Field(default="", max_length=500)
    people: list[MatrixId] = Field(default=[], max_length=MAX_PEOPLE)
    answer_minutes: Literal[30, 60, 120, 240, 480] = 60

    @model_validator(mode="after")
    def check_kind(self):
        standup = self.does == "standup"
        if bool(self.question) != standup or bool(self.instructions) == standup:
            raise ValueError("a run has instructions, and a standup a question")
        if self.people and not standup:
            raise ValueError("only a standup asks people")
        return self

    def next_after(self, moment: datetime) -> datetime:
        return next_after(
            self.days, time.fromisoformat(self.time), self.time_zone, moment
        )


class Schedule(NewSchedule):
    id: str
    created_at: datetime
    # Its owner, or `operator`.
    created_by: str
    next_at: datetime
    # The last run that ended well.
    last_run_at: datetime | None = None
    problem: ScheduleProblem | None = None
    # In a row.
    failures: int = 0
    paused_at: datetime | None = None


class ScheduleRecords:
    """Besides a schedule's own fields, its record has `counted`, the last run whose result
    was added up, and `tell_at`, while its owner has yet to hear that it was paused."""

    def __init__(self, database):
        self.schedules = database.schedules
        self.runs = database.executions

    async def initialize(self):
        await self.schedules.create_index("next_at")
        # `schedule_open`: runs of schedules whose result wasn't added up yet.
        await self.runs.create_index(
            [("schedule_open", 1), ("status", 1)],
            partialFilterExpression={"schedule_open": True},
        )

    @staticmethod
    def decode(data: dict) -> Schedule:
        data["id"] = data.pop("_id")
        return Schedule.model_validate(
            {name: data[name] for name in Schedule.model_fields if name in data}
        )

    async def add(self, schedule: Schedule):
        await self.schedules.insert_one(
            {"_id": schedule.id, **schedule.model_dump(exclude={"id"})}
        )

    async def get(self, identifier: str) -> Schedule | None:
        data = await self.schedules.find_one({"_id": identifier})
        return self.decode(data) if data else None

    async def all(self) -> list[Schedule]:
        return [
            self.decode(data) async for data in self.schedules.find().sort("created_at")
        ]

    async def due(self, now: datetime) -> list[Schedule]:
        rows = self.schedules.find({"next_at": {"$lte": now}, "paused_at": None})
        return [self.decode(data) async for data in rows.sort("next_at")]

    async def move_on(self, schedule: Schedule, now: datetime, **changes) -> bool:
        """To the next time after now. False if another process already did."""
        result = await self.schedules.update_one(
            {"_id": schedule.id, "next_at": schedule.next_at, "paused_at": None},
            {"$set": {"next_at": schedule.next_after(now), **changes}},
        )
        return result.modified_count > 0

    async def delete(self, identifier: str) -> Schedule | None:
        data = await self.schedules.find_one_and_delete({"_id": identifier})
        return self.decode(data) if data else None

    async def forget_agent(self, agent_id: str):
        await self.schedules.delete_many({"agent_id": agent_id})

    async def count(
        self, run: dict, problem: ScheduleProblem | None, now: datetime
    ) -> None:
        """Add up the result of a run, once however often this is repeated."""
        identifier = run["schedule"]
        changes: dict = {"$set": {"counted": run["_id"], "problem": problem}}
        if problem is None:
            changes["$set"] |= {"failures": 0, "last_run_at": run["created_at"]}
        elif problem != "agent_off":
            # An agent that was turned off is a decision, not a failure: its schedules go on
            # when it is turned on again.
            changes["$inc"] = {"failures": 1}
        await self.schedules.update_one(
            {"_id": identifier, "counted": {"$ne": run["_id"]}}, changes
        )
        await self.schedules.update_one(
            {"_id": identifier, "failures": {"$gte": PAUSE_AFTER}, "paused_at": None},
            {"$set": {"paused_at": now, "tell_at": now}},
        )
        await self.runs.update_one(
            {"_id": run["_id"]}, {"$unset": {"schedule_open": ""}}
        )

    async def resume(self, schedule: Schedule, now: datetime) -> Schedule | None:
        """None if someone else resumed or deleted it in the meantime."""
        data = await self.schedules.find_one_and_update(
            {"_id": schedule.id, "paused_at": {"$ne": None}},
            {
                "$set": {
                    "paused_at": None,
                    "failures": 0,
                    "problem": None,
                    "next_at": schedule.next_after(now),
                },
                "$unset": {"tell_at": ""},
            },
            return_document=ReturnDocument.AFTER,
        )
        return self.decode(data) if data else None

    async def claim_untold(self, now: datetime) -> Schedule | None:
        """A paused schedule whose owner doesn't know yet, for one process at a time."""
        data = await self.schedules.find_one_and_update(
            {"tell_at": {"$lte": now}, "paused_at": {"$ne": None}},
            {"$set": {"tell_at": now + TELL_AGAIN}},
        )
        return self.decode(data) if data else None

    async def told(self, identifier: str):
        await self.schedules.update_one(
            {"_id": identifier}, {"$unset": {"tell_at": ""}}
        )
