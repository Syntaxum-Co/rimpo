"""Runs that no person asked for, started by an event or by the clock: where they may
happen. Nobody is there to approve what one would do, so the worker gives it no tools."""

from typing import TYPE_CHECKING, Literal

import httpx

from .integrations import Matrix
from .models import Agent

if TYPE_CHECKING:
    from .worker import Worker

# Why a run can't happen now, for administrators.
Problem = Literal[
    "agent_off",
    "agent_account",
    "room_not_joined",
    "room_encrypted",
    "room_not_allowed",
    "provider_unavailable",
    "send_refused",
]


class Refused(Exception):
    """What asks for the run is fine, and its room or agent isn't."""

    def __init__(self, problem: Problem):
        super().__init__(problem)
        self.problem: Problem = problem


def asked_by_person(job: dict) -> bool:
    """Only a person's Matrix ID starts like this; `webhook:…` and `schedule:…` don't."""
    return job["sender"].startswith("@")


async def access(
    worker: "Worker", agent_id: str, room_id: str, *, starts: bool
) -> tuple[Agent, Matrix]:
    """The agent, if it may post in the room at this moment and, to start it, if what is
    there may go to its provider."""
    agent = await worker.store.get_agent(agent_id)
    if agent is None or not agent.enabled:
        raise Refused("agent_off")
    if starts:
        policy = agent.rooms.get(room_id)
        if policy is None or policy.share_with_provider != agent.provider:
            raise Refused("room_not_allowed")
        if agent.provider not in worker.providers:
            raise Refused("provider_unavailable")
    try:
        matrix = worker.matrix(agent.id)
        identity = await matrix.whoami()
    except (OSError, ValueError):
        raise Refused("agent_account") from None
    except httpx.HTTPStatusError as error:
        if error.response.status_code in (401, 403):
            raise Refused("agent_account") from None
        raise
    if identity != agent.matrix_user_id:
        raise Refused("agent_account")
    if not await matrix.is_joined(room_id, agent.matrix_user_id):
        raise Refused("room_not_joined")
    # What starts the run is stored in the clear. Once a room was seen encrypted, a
    # homeserver that says otherwise isn't believed.
    if await worker.room_encryption(matrix, room_id) is not None:
        raise Refused("room_encrypted")
    return agent, matrix
