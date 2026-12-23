"""Routes for a person's own calendars, and the page they come back to after signing in.
docs/calendar.md has the contract."""

from datetime import date
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, StringConstraints

from ..models import MatrixId, RoomId
from ..reading.api import Authorization, Strict, answer, parse, session
from ..reading.service import Refused
from ..schedule_texts import Language
from .accounts import CalendarError, Connected, Service
from .page import page
from .questions import Agenda, CalendarAnswer, CalendarPreview

router = APIRouter()

Zone = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_+/-]{1,64}$")]
Question = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)
]


class Start(Strict):
    language: Language


class SignIn(BaseModel):
    url: str


class Code(Strict):
    code: Annotated[str, StringConstraints(min_length=1, max_length=32)]


class Disconnected(BaseModel):
    # Whether the service was told too. Otherwise the person can remove the access there.
    revoked: bool


class Days(Strict):
    first: date
    last: date
    zone: Zone


class Ask(Days):
    agent: MatrixId
    question: Question


class Send(Days):
    question: Question
    language: Language


def time_zone(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError, OSError):
        raise Refused(422, "unknown time zone") from None


async def person(request: Request, authorization: str | None) -> str:
    _, identity = await session(request, authorization)
    if await request.app.state.store.is_agent_account(identity):
        raise HTTPException(403, "agents have no calendar")
    return identity


async def handled(work, response: Response):
    async def translated():
        try:
            return await work
        except CalendarError as error:
            raise Refused(error.status, error.problem) from None

    return await answer(translated(), response)


@router.get("/calendars", response_model=list[Connected])
async def calendars(
    request: Request, response: Response, authorization: Authorization = None
):
    identity = await person(request, authorization)
    accounts = request.app.state.worker.calendars.accounts
    return await handled(accounts.list(identity), response)


@router.get("/calendars/callback", response_class=HTMLResponse)
async def callback(
    request: Request, state: str = "", code: str | None = None
) -> HTMLResponse:
    """Where Google and Microsoft send the browser. It has no Matrix session."""
    accounts = request.app.state.worker.calendars.accounts
    if not state or len(state) > 128 or len(code or "") > 8192:
        return page("en", None, None)
    try:
        sign_in = await accounts.returned(state, code)
    except CalendarError:
        return page("en", None, None)
    return page(sign_in["language"], sign_in["identity"], sign_in["code"])


@router.post("/calendars/{service}/sign-in", response_model=SignIn)
async def start(
    service: Service,
    request: Request,
    response: Response,
    authorization: Authorization = None,
):
    identity = await person(request, authorization)
    body = await parse(request, Start)
    accounts = request.app.state.worker.calendars.accounts

    async def work():
        return SignIn(url=await accounts.start(identity, service, body.language))

    return await handled(work(), response)


@router.post("/calendars/{service}/code", status_code=204)
async def finish(
    service: Service,
    request: Request,
    response: Response,
    authorization: Authorization = None,
):
    identity = await person(request, authorization)
    body = await parse(request, Code)
    accounts = request.app.state.worker.calendars.accounts
    await handled(accounts.finish(identity, service, body.code), response)


@router.delete("/calendars/{service}", response_model=Disconnected)
async def disconnect(
    service: Service,
    request: Request,
    response: Response,
    authorization: Authorization = None,
):
    identity = await person(request, authorization)
    accounts = request.app.state.worker.calendars.accounts

    async def work():
        return Disconnected(revoked=await accounts.disconnect(identity, service))

    return await handled(work(), response)


@router.post(
    "/calendars/events", response_model=Agenda, response_model_exclude_none=True
)
async def events(
    request: Request, response: Response, authorization: Authorization = None
):
    identity = await person(request, authorization)
    body = await parse(request, Days)
    questions = request.app.state.worker.calendar_questions

    async def work():
        zone = time_zone(body.zone)
        return await questions.agenda(identity, body.first, body.last, zone)

    return await handled(work(), response)


@router.post(
    "/rooms/{room_id}/calendar/question",
    response_model=CalendarPreview,
    response_model_exclude_none=True,
)
async def preview(
    room_id: RoomId,
    request: Request,
    response: Response,
    authorization: Authorization = None,
):
    """The room is only what allows the person to call the agent. It gets nothing."""
    identity = await person(request, authorization)
    body = await parse(request, Ask)
    questions = request.app.state.worker.calendar_questions

    async def work():
        return await questions.preview(
            identity,
            room_id,
            body.agent,
            body.question,
            body.first,
            body.last,
            time_zone(body.zone),
        )

    return await handled(work(), response)


@router.post(
    "/rooms/{room_id}/calendar/{confirmation}/send",
    response_model=CalendarAnswer,
    response_model_exclude_none=True,
)
async def send(
    room_id: RoomId,
    confirmation: Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")],
    request: Request,
    response: Response,
    authorization: Authorization = None,
):
    identity = await person(request, authorization)
    body = await parse(request, Send)
    questions = request.app.state.worker.calendar_questions

    async def work():
        return await questions.send(
            identity,
            room_id,
            confirmation,
            body.language,
            body.question,
            body.first,
            body.last,
            time_zone(body.zone),
        )

    return await handled(work(), response)
