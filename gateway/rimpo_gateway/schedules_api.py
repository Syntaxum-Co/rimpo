"""Administration of schedules. Its routes are included where access is checked."""

import httpx
from fastapi import APIRouter, HTTPException, Request

from .admin_audit import audit
from .schedule_records import NewSchedule, Schedule
from .schedules import MAX_SCHEDULES, Schedules
from .unattended import Refused

router = APIRouter()


def of(request: Request) -> Schedules:
    return request.app.state.worker.schedules


@router.get("/schedules", response_model=list[Schedule])
async def list_schedules(request: Request):
    return await of(request).records.all()


@router.post("/schedules", response_model=Schedule, status_code=201)
async def create_schedule(request: Request):
    schedules = of(request)
    try:
        new = NewSchedule.model_validate(await request.json())
    except ValueError:
        raise HTTPException(422, "invalid schedule") from None
    if len(await schedules.records.all()) >= MAX_SCHEDULES:
        raise HTTPException(409, "too many schedules")
    creator = getattr(request.state, "workspace_admin", "operator")
    try:
        created = await schedules.create(new, creator)
    except Refused as refusal:
        raise HTTPException(422, refusal.problem) from None
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(502, "Matrix room verification unavailable") from None
    await audit(
        request,
        "schedule.create",
        created.id,
        details=new.model_dump(
            include={"name", "room_id", "agent_id", "does", "days", "time", "time_zone"}
        ),
    )
    return created


@router.post("/schedules/{schedule_id}/resume", response_model=Schedule)
async def resume_schedule(schedule_id: str, request: Request):
    schedules = of(request)
    schedule = await schedules.records.get(schedule_id)
    if schedule is None:
        raise HTTPException(404, "schedule not found")
    try:
        resumed = await schedules.resume(schedule)
    except Refused as refusal:
        raise HTTPException(422, refusal.problem) from None
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(502, "Matrix room verification unavailable") from None
    if resumed is None:
        raise HTTPException(409, "the schedule isn't paused")
    await audit(
        request, "schedule.resume", schedule_id, details={"name": schedule.name}
    )
    return resumed


@router.delete("/schedules/{schedule_id}", status_code=204)
async def delete_schedule(schedule_id: str, request: Request):
    deleted = await of(request).records.delete(schedule_id)
    if deleted is None:
        raise HTTPException(404, "schedule not found")
    await audit(
        request,
        "schedule.delete",
        schedule_id,
        details={"name": deleted.name, "room_id": deleted.room_id},
    )
