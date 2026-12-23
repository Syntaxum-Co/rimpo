"""When a schedule happens. A time of day belongs to a time zone, so what is stored is the
person's choice, and each moment is worked out from it."""

from collections.abc import Collection
from datetime import UTC, date, datetime, time, timedelta
from functools import cache
from typing import Literal
from zoneinfo import ZoneInfo, available_timezones

Day = Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
DAYS: tuple[Day, ...] = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


@cache
def zone_names() -> frozenset[str]:
    return frozenset(available_timezones())


def known_zone(name: str) -> str:
    # Asked by name first, because a name is also a path to a file.
    if name not in zone_names():
        raise ValueError("unknown time zone")
    return name


def occurrence(day: date, at: time, zone: ZoneInfo) -> datetime:
    """The one moment of that day. A time that the clocks skip happens as much later as they
    jumped, and of one that they repeat only the first counts."""
    return datetime.combine(day, at, zone).astimezone(UTC)


def next_after(
    days: Collection[Day], at: time, zone_name: str, after: datetime
) -> datetime:
    """The first moment after `after`, never `after` itself."""
    zone = ZoneInfo(zone_name)
    # A skipped time can end up on the day after its own.
    first = after.astimezone(zone).date() - timedelta(days=1)
    for offset in range(10):
        day = first + timedelta(days=offset)
        if DAYS[day.weekday()] in days:
            moment = occurrence(day, at, zone)
            if moment > after:
                return moment
    raise ValueError("a schedule needs at least one day")
