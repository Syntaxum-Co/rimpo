"""Administration of webhooks, whose routes are included where access is checked, and the
one public route, where services deliver their events."""

import asyncio

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, ValidationError

from .admin_audit import audit
from .events import Event
from .present import problems
from .webhooks import (
    MAX_BODY,
    MAX_WEBHOOKS,
    Busy,
    NewWebhook,
    NotAccepted,
    Refused,
    TooMany,
    Webhook,
    Webhooks,
    WebhookStatus,
    WebhookWithSecret,
)

router = APIRouter()
deliveries = APIRouter()

BODY_SECONDS = 10


def configured(request: Request) -> Webhooks:
    webhooks = request.app.state.worker.webhooks
    if webhooks is None:
        raise HTTPException(404, "webhooks are not configured on this Gateway")
    return webhooks


async def existing(webhooks: Webhooks, webhook_id: str) -> Webhook:
    webhook = await webhooks.records.get(webhook_id)
    if webhook is None:
        raise HTTPException(404, "webhook not found")
    return webhook


@router.get("/webhooks", response_model=list[WebhookStatus])
async def list_webhooks(request: Request):
    webhooks = configured(request)
    return [webhooks.status(webhook) for webhook in await webhooks.records.all()]


@router.post("/webhooks", response_model=WebhookWithSecret, status_code=201)
async def create_webhook(request: Request, response: Response):
    webhooks = configured(request)
    try:
        new = NewWebhook.model_validate(await request.json())
    except ValueError:
        raise HTTPException(422, "invalid webhook") from None
    if len(await webhooks.records.all()) >= MAX_WEBHOOKS:
        raise HTTPException(409, "too many webhooks")
    creator = getattr(request.state, "workspace_admin", "operator")
    try:
        created = await webhooks.create(new, creator)
    except Refused as refusal:
        raise HTTPException(422, refusal.problem) from None
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(502, "Matrix room verification unavailable") from None
    await audit(
        request,
        "webhook.create",
        created.id,
        details=new.model_dump(exclude={"instructions"}),
    )
    response.headers["Cache-Control"] = "no-store"
    return created


class Rotation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # For an hour, so that the service can be changed without losing events. Not for a
    # secret that leaked.
    keep_previous: bool


@router.post("/webhooks/{webhook_id}/rotate", response_model=WebhookWithSecret)
async def rotate_webhook(
    webhook_id: str, rotation: Rotation, request: Request, response: Response
):
    webhooks = configured(request)
    webhook = await existing(webhooks, webhook_id)
    rotated = await webhooks.rotate(webhook, rotation.keep_previous)
    if rotated is None:
        raise HTTPException(409, "webhook changed during rotation")
    await audit(
        request, "webhook.rotate", webhook_id, details=rotation.model_dump(mode="json")
    )
    response.headers["Cache-Control"] = "no-store"
    return rotated


@router.delete("/webhooks/{webhook_id}", status_code=204)
async def revoke_webhook(webhook_id: str, request: Request):
    revoked = await configured(request).records.delete(webhook_id)
    if revoked is None:
        raise HTTPException(404, "webhook not found")
    await audit(
        request,
        "webhook.revoke",
        webhook_id,
        details={"name": revoked.name, "room_id": revoked.room_id},
    )


async def read_body(request: Request, limit: int = MAX_BODY) -> bytes:
    """The bytes as they came, which are what was signed."""
    body = bytearray()
    try:
        async with asyncio.timeout(BODY_SECONDS):
            async for chunk in request.stream():
                body += chunk
                if len(body) > limit:
                    raise HTTPException(413, "the body is too large")
    except TimeoutError:
        raise HTTPException(408, "the body took too long") from None
    return bytes(body)


@deliveries.post("/hooks/{webhook_id}", status_code=202)
async def deliver(webhook_id: str, request: Request, response: Response):
    """Until the signature is checked, the answers are the same for any address."""
    media_type = request.headers.get("content-type", "").partition(";")[0]
    if media_type.strip().lower() != "application/json":
        raise HTTPException(415, "send application/json")
    body = await read_body(request)
    webhooks = request.app.state.worker.webhooks
    try:
        if webhooks is None:
            raise NotAccepted
        webhook, message_id = await webhooks.authenticate(
            webhook_id, request.headers, body
        )
        await webhooks.count(webhook)
        event = Event.model_validate_json(body)
        fresh = await webhooks.receive(webhook, message_id, event)
    except NotAccepted:
        raise HTTPException(401, "not accepted") from None
    except TooMany:
        raise HTTPException(
            429, "too many events", headers={"Retry-After": "60"}
        ) from None
    except ValidationError as error:
        raise HTTPException(
            422, {"error": "invalid event", "problems": problems(error)}
        ) from None
    except Refused:
        # The reason is for administrators, who find it in the list of webhooks.
        raise HTTPException(403, "this webhook can't be used now") from None
    except Busy:
        raise HTTPException(
            409, "this event is being processed", headers={"Retry-After": "120"}
        ) from None
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(
            503, "try again later", headers={"Retry-After": "30"}
        ) from None
    if not fresh:
        # A success, or the service would keep sending it.
        response.status_code = 200
        return {"status": "repeated"}
    return {"status": "accepted"}
