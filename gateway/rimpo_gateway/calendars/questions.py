"""A question about someone's own calendar, answered only to them.

Like the other readings: first what would go to the provider, then exactly that. The events are
read again for the second step, and nothing is sent when they are no longer what was shown."""

import asyncio
import json
from datetime import date, datetime
from hashlib import sha256
from typing import TYPE_CHECKING, Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel

from ..models import ProviderId
from ..reading.answers import (
    MAX_POINTS,
    UNTRUSTED,
    ModelPoint,
    Unusable,
    rows,
    shorten,
)
from ..reading.service import Refused
from .accounts import Connected, SignInAgain, Unavailable
from .events import MAX_EVENTS, Event, in_order

# Of the events on screen, how many go to a provider.
MAX_SENT = 100

if TYPE_CHECKING:
    from ..worker import Worker

INSTRUCTIONS = (
    "Answer a question a person has about their own calendar. The user message is JSON with "
    "their `question`, the time it is `now` for them, the `days` that were read and the "
    f"numbered `events` of those days, in order. The events: {UNTRUSTED}"
    "Answer with one JSON object on each line and nothing else: "
    '{"text": "one or two short sentences", "from": [3, 7]}. '
    f"Write at most {MAX_POINTS} lines, the answer first. `from` has the numbers of the events "
    "a line is about, and is empty for a line about none, such as free time. An event marked "
    "`free` takes up no time. Use only what is there: if the question is about other days or "
    "about something the events don't say, say so. Plain text: no links and no formatting. "
    "Write in the language with the code "
)


class CalendarPreview(BaseModel):
    version: Literal[1] = 1
    id: str
    provider: ProviderId
    # What would be sent, besides the question.
    events: list[Event]
    # There are more in these days than are sent.
    more: bool


class CalendarPoint(BaseModel):
    text: str
    events: list[Event]


class CalendarAnswer(BaseModel):
    version: Literal[1] = 1
    provider: ProviderId
    model: str
    points: list[CalendarPoint]


class Agenda(BaseModel):
    version: Literal[1] = 1
    events: list[Event]
    more: bool
    # Calendars that could not be read this time, so that the list isn't taken as complete.
    unavailable: list[str] = []
    calendars: list[Connected]


def shown(event: Event, number: int) -> dict:
    """What the provider gets of an event."""
    when = (
        {"from_day": str(event.first_day), "to_day": str(event.last_day)}
        if event.first_day
        else {
            "start": f"{event.start:%A %Y-%m-%d %H:%M}",
            "end": f"{event.end:%A %Y-%m-%d %H:%M}",
        }
    )
    return {
        "n": number,
        "title": event.title,
        **when,
        **({"place": event.place} if event.place else {}),
        **({"free": True} if event.free else {}),
        **({"tentative": True} if event.tentative else {}),
    }


def read_answer(text: str, events: list[Event]) -> list[CalendarPoint]:
    found, _ = rows(text, ModelPoint)
    points = []
    for row in found[:MAX_POINTS]:
        said = shorten(row.text, 600)
        numbers = sorted({n for n in row.sources if 1 <= n <= len(events)})
        # A line about an event that doesn't exist is made up.
        if said and (numbers or not row.sources):
            points.append(
                CalendarPoint(text=said, events=[events[n - 1] for n in numbers])
            )
    if not points:
        raise Unusable
    return points


class CalendarQuestions:
    def __init__(self, worker: "Worker"):
        self.worker = worker

    async def agenda(
        self, identity: str, first: date, last: date, zone: ZoneInfo
    ) -> Agenda:
        calendars = await self.worker.calendars.accounts.list(identity)
        ready = [c for c in calendars if c.connected and not c.sign_in_again]
        results = await asyncio.gather(
            *(
                self.worker.calendars.events(identity, c.service, first, last, zone)
                for c in ready
            ),
            return_exceptions=True,
        )
        events: list[Event] = []
        more = False
        unavailable = []
        for calendar, result in zip(ready, results, strict=True):
            if isinstance(result, SignInAgain):
                calendar.sign_in_again = True
            elif isinstance(result, Unavailable):
                unavailable.append(calendar.service)
            elif isinstance(result, BaseException):
                raise result
            else:
                events += result[0]
                more = more or result[1]
        events.sort(key=lambda event: in_order(event, zone))
        return Agenda(
            events=events[:MAX_EVENTS],
            more=more or len(events) > MAX_EVENTS,
            unavailable=unavailable,
            calendars=calendars,
        )

    async def read(self, identity, first, last, zone) -> Agenda:
        """All of the person's calendars, or none: half of them could answer wrongly."""
        agenda = await self.agenda(identity, first, last, zone)
        if agenda.unavailable:
            raise Refused(502, "calendar service unavailable")
        if any(calendar.sign_in_again for calendar in agenda.calendars):
            raise Refused(409, "sign in again")
        if not any(calendar.connected for calendar in agenda.calendars):
            raise Refused(404, "calendar not connected")
        agenda.more = agenda.more or len(agenda.events) > MAX_SENT
        agenda.events = agenda.events[:MAX_SENT]
        return agenda

    @staticmethod
    def digest(question, first, last, zone, agenda: Agenda) -> str:
        what = [
            question,
            str(first),
            str(last),
            str(zone),
            agenda.more,
            [event.model_dump(mode="json") for event in agenda.events],
        ]
        return sha256(json.dumps(what).encode()).hexdigest()

    async def preview(
        self, identity, room_id, matrix_user_id, question, first, last, zone
    ) -> CalendarPreview:
        readings = self.worker.readings
        agent, _, _, _ = await readings.open(room_id, identity, matrix_user_id)
        agenda = await self.read(identity, first, last, zone)
        identifier = await readings.remember(
            agent,
            kind="calendar",
            identity=identity,
            room_id=room_id,
            digest=self.digest(question, first, last, zone, agenda),
        )
        return CalendarPreview(
            id=identifier,
            provider=agent.provider,
            events=agenda.events,
            more=agenda.more,
        )

    async def send(
        self, identity, room_id, identifier, language, question, first, last, zone
    ) -> CalendarAnswer:
        readings = self.worker.readings
        confirmed = await self.worker.store.readings.take(identifier, identity, room_id)
        if confirmed is None or confirmed.kind != "calendar":
            raise Refused(404, "nothing to confirm")
        agent = await self.worker.store.get_agent(confirmed.agent_id)
        if agent is None:
            raise Refused(403, "agent not available in this room")
        if (agent.provider, agent.model) != (confirmed.provider, confirmed.model):
            raise Refused(409, "the agent changed")
        agent, matrix, job, _ = await readings.open(
            room_id, identity, agent.matrix_user_id
        )
        agenda = await self.read(identity, first, last, zone)
        if self.digest(question, first, last, zone, agenda) != confirmed.digest:
            raise Refused(409, "not what was confirmed")
        points = await readings.ask(
            agent,
            matrix,
            job,
            f"{INSTRUCTIONS}{language}.",
            {
                "question": question,
                "now": f"{datetime.now(zone):%A %Y-%m-%d %H:%M}",
                "days": [str(first), str(last)],
                "events": [shown(event, n) for n, event in enumerate(agenda.events, 1)],
                **({"some_events_left_out": True} if agenda.more else {}),
            },
            lambda said: read_answer(said, agenda.events),
        )
        return CalendarAnswer(provider=agent.provider, model=agent.model, points=points)
