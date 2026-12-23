"""Routes for people, with their own Matrix session. docs/catch-up.md has the contract."""

from datetime import date
from typing import Annotated, TypeVar

import httpx
from fastapi import APIRouter, Header, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from ..models import EventId, MatrixId, RoomId
from ..webhooks_api import read_body
from .service import MissedPreview, Proposals, Refused, Summary, TranscriptPreview
from .transcripts import MAX_TRANSCRIPT_BYTES

# JSON escapes some characters of the transcript.
MAX_REQUEST = MAX_TRANSCRIPT_BYTES + 48 * 1024

router = APIRouter()

Transcript = Annotated[
    str, StringConstraints(min_length=1, max_length=MAX_TRANSCRIPT_BYTES)
]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MissedRequest(Strict):
    agent: MatrixId
    since: EventId


class TranscriptRequest(Strict):
    agent: MatrixId
    text: Transcript
    day: date


class Confirm(Strict):
    language: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9-]{2,35}$")]
    text: Transcript | None = Field(default=None)


Body = TypeVar("Body", bound=Strict)


async def parse(request: Request, model: type[Body]) -> Body:
    """Without repeating what was sent, which is private, in an error."""
    try:
        return model.model_validate_json(await read_body(request, MAX_REQUEST))
    except ValueError:
        raise HTTPException(422, "invalid request") from None


async def answer(work, response: Response):
    response.headers["Cache-Control"] = "no-store"
    try:
        return await work
    except Refused as refusal:
        raise HTTPException(refusal.status, refusal.problem) from None
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(502, "homeserver unavailable") from None


async def session(request: Request, authorization: str | None):
    from ..app import matrix_session

    return await matrix_session(request, authorization)


Authorization = Annotated[str | None, Header()]


@router.post("/rooms/{room_id}/reading/missed", response_model=MissedPreview)
async def preview_missed(
    room_id: RoomId,
    request: Request,
    response: Response,
    authorization: Authorization = None,
):
    reader, identity = await session(request, authorization)
    body = await parse(request, MissedRequest)
    readings = request.app.state.worker.readings
    return await answer(
        readings.preview_missed(reader, identity, room_id, body.agent, body.since),
        response,
    )


@router.post("/rooms/{room_id}/reading/transcript", response_model=TranscriptPreview)
async def preview_transcript(
    room_id: RoomId,
    request: Request,
    response: Response,
    authorization: Authorization = None,
):
    _, identity = await session(request, authorization)
    body = await parse(request, TranscriptRequest)
    readings = request.app.state.worker.readings
    return await answer(
        readings.preview_transcript(identity, room_id, body.agent, body.text, body.day),
        response,
    )


@router.post(
    "/rooms/{room_id}/reading/{confirmation}/send", response_model=Summary | Proposals
)
async def send(
    room_id: RoomId,
    confirmation: Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")],
    request: Request,
    response: Response,
    authorization: Authorization = None,
):
    reader, identity = await session(request, authorization)
    body = await parse(request, Confirm)
    readings = request.app.state.worker.readings
    return await answer(
        readings.send(
            reader, identity, room_id, confirmation, body.language, body.text
        ),
        response,
    )
