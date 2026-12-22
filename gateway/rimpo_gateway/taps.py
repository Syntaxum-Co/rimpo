"""Taps on the buttons of an agent's answer.

A tap only names a button. What it asks is read from the answer the Gateway published,
which stays on the homeserver, encrypted in an encrypted room, and is stored nowhere else."""

from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from .models import EventId
from .present import ASK, UI_KEY, UI_VERSION

ACTION_EVENT = "com.rimpo.agent.action"
# Longer than a run may take, so that a second tap cannot start while the first is answered.
REPEAT_SECONDS = 90


class Source(BaseModel):
    surfaceId: str = Field(max_length=64)
    sourceComponentId: str = Field(max_length=64)
    name: Literal[ASK]


class Interface(BaseModel):
    version: Literal[UI_VERSION]
    action: Source


class Reference(BaseModel):
    rel_type: Literal["m.reference"]
    event_id: EventId


class Tap(BaseModel):
    """The parts that matter. The rest, such as the prompt it repeats, is not read."""

    version: Literal[1]
    action: Literal[ASK]
    ui: Interface = Field(alias=UI_KEY)
    target: Reference = Field(alias="m.relates_to")


def read_tap(event: dict) -> Tap | None:
    try:
        return Tap.model_validate(event.get("content"))
    except ValidationError:
        return None


def published_prompt(content: dict, tap: Tap, surface_id: str) -> str | None:
    """What the tapped button asks, if the answer with this surface has that button."""
    try:
        surface = content[UI_KEY]["createSurface"]
        if surface["surfaceId"] != surface_id or tap.ui.action.surfaceId != surface_id:
            return None
        for component in surface["components"]:
            if component["id"] == tap.ui.action.sourceComponentId:
                event = component["action"]["event"]
                return event["context"]["prompt"] if event["name"] == ASK else None
    except (KeyError, TypeError):
        pass
    return None
