"""Reading the events of some days from Google and Outlook, into one shape.

Google asks agents to go through its own MCP server. Only the title, the time and the place are
kept: descriptions, guests and links to meetings stay out."""

import json
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import httpx
import httpx2
from mcp import ClientSession
from mcp_types import TextContent
from pydantic import BaseModel

from ..mcp_client import McpClient, McpError, direct, parse_servers, resolve_host
from ..reading.transcripts import one_line
from .accounts import CalendarAccounts, CalendarError, Service, Unavailable

GOOGLE = parse_servers("google=https://calendarmcp.googleapis.com/mcp/v1")
GRAPH = "https://graph.microsoft.com/v1.0/me/calendarView"
MAX_EVENTS = 250
# A month as a calendar shows it: six whole weeks.
MAX_DAYS = 42


class Event(BaseModel):
    service: Service
    title: str
    # With the offset of the person's time zone; for whole days, the first and the last.
    start: datetime | None = None
    end: datetime | None = None
    first_day: date | None = None
    last_day: date | None = None
    place: str = ""
    # Doesn't take up time in the calendar.
    free: bool = False
    tentative: bool = False


class PersonalMcp(McpClient):
    """The MCP client, with the token of one person instead of one from a file."""

    def __init__(self, token: str, connect, resolve):
        super().__init__(GOOGLE, None, connect, resolve)
        self.token = token

    def credential(self, name: str) -> str:
        return self.token


def words(value: Any, limit: int) -> str:
    text = one_line(value) if isinstance(value, str) else ""
    return text if len(text) <= limit else f"{text[: limit - 1].rstrip()}…"


def whole_days(start: str, end: str) -> dict[str, date]:
    """Calendars give the day after the last one."""
    first = date.fromisoformat(start[:10])
    last = date.fromisoformat(end[:10]) - timedelta(days=1)
    return {"first_day": first, "last_day": max(first, last)}


def google_event(item: dict, zone: ZoneInfo) -> Event | None:
    if item.get("status") == "cancelled" or any(
        guest.get("self") and guest.get("responseStatus") == "declined"
        for guest in item.get("attendees") or []
    ):
        return None
    start, end = item["start"], item["end"]
    if start.get("date"):
        when: dict[str, Any] = whole_days(start["date"], end["date"])
    else:
        when = {
            name: moment(side["dateTime"], side.get("timeZone"), zone)
            for name, side in (("start", start), ("end", end))
        }
    return Event(
        service="google",
        title=words(item.get("summary"), 200),
        place=words(item.get("location"), 200),
        free=item.get("availability") == "AVAILABILITY_FREE"
        or item.get("transparency") == "transparent",
        tentative=item.get("status") == "tentative",
        **when,
    )


def moment(text: str, own_zone: str | None, zone: ZoneInfo) -> datetime:
    # Outlook gives seven decimals, and says UTC apart.
    head, dot, rest = text.partition(".")
    offset = rest.lstrip("0123456789")
    parsed = datetime.fromisoformat(head + (offset if dot else ""))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=ZoneInfo(own_zone) if own_zone else zone)
    return parsed.astimezone(zone)


def outlook_event(item: dict, zone: ZoneInfo) -> Event | None:
    if (
        item.get("isCancelled")
        or (item.get("responseStatus") or {}).get("response") == "declined"
    ):
        return None
    start, end = item["start"], item["end"]
    if item.get("isAllDay"):
        when: dict[str, Any] = whole_days(start["dateTime"], end["dateTime"])
    else:
        when = {
            name: moment(side["dateTime"], side.get("timeZone"), zone)
            for name, side in (("start", start), ("end", end))
        }
    return Event(
        service="outlook",
        title=words(item.get("subject"), 200),
        place=words((item.get("location") or {}).get("displayName"), 200),
        free=item.get("showAs") == "free",
        tentative=item.get("showAs") == "tentative",
        **when,
    )


def in_order(event: Event, zone: ZoneInfo) -> tuple:
    if event.first_day:
        start = datetime.combine(event.first_day, datetime.min.time(), zone)
        return start.astimezone(UTC), 0, event.title
    assert event.start is not None
    return event.start.astimezone(UTC), 1, event.title


class Calendars:
    def __init__(
        self,
        accounts: CalendarAccounts,
        http: httpx.AsyncClient,
        connect: Callable[[], httpx2.AsyncBaseTransport] = direct,
        resolve=resolve_host,
    ):
        self.accounts = accounts
        self.http = http
        self.connect = connect
        self.resolve = resolve

    async def events(
        self, identity: str, service: Service, first: date, last: date, zone: ZoneInfo
    ) -> tuple[list[Event], bool]:
        """The events of these days in order, and whether there are more than fit."""
        if last < first or (last - first).days >= MAX_DAYS:
            raise CalendarError(422, "invalid days")
        token = await self.accounts.access_token(identity, service)
        start = datetime.combine(first, datetime.min.time(), zone)
        end = datetime.combine(last + timedelta(days=1), datetime.min.time(), zone)
        read, shape = (
            (self.google, google_event)
            if service == "google"
            else (self.outlook, outlook_event)
        )
        items, more = await read(identity, token, start, end)
        try:
            found = [shape(item, zone) for item in items]
        except (KeyError, TypeError, ValueError, AttributeError):
            raise Unavailable from None
        events = sorted(
            (event for event in found if event), key=lambda e: in_order(e, zone)
        )
        return events[:MAX_EVENTS], more or len(events) > MAX_EVENTS

    async def google(
        self, identity: str, token: str, start: datetime, end: datetime
    ) -> tuple[list[dict], bool]:
        zone = str(start.tzinfo)
        client = PersonalMcp(token, self.connect, self.resolve)

        async def work(session: ClientSession):
            return await session.call_tool(
                "list_events",
                {
                    "startTime": start.replace(tzinfo=None).isoformat(),
                    "endTime": end.replace(tzinfo=None).isoformat(),
                    "timeZone": zone,
                    "orderBy": "startTime",
                    "pageSize": MAX_EVENTS,
                },
            )

        try:
            result = await client.session("google", work)
        except McpError:
            await self.accounts.refused(identity, "google")
            raise Unavailable from None
        body = result.structured_content
        if body is None:
            texts = [c.text for c in result.content if isinstance(c, TextContent)]
            try:
                body = json.loads("".join(texts))
            except ValueError:
                body = None
        if result.is_error or not isinstance(body, dict):
            await self.accounts.refused(identity, "google")
            raise Unavailable
        items = body.get("events") or []
        if not isinstance(items, list):
            raise Unavailable
        return items, bool(body.get("nextPageToken"))

    async def outlook(
        self, identity: str, token: str, start: datetime, end: datetime
    ) -> tuple[list[dict], bool]:
        try:
            answer = await self.http.get(
                GRAPH,
                params={
                    "startDateTime": start.isoformat(),
                    "endDateTime": end.isoformat(),
                    "$select": "subject,start,end,isAllDay,isCancelled,location,showAs,"
                    "responseStatus",
                    "$orderby": "start/dateTime",
                    "$top": str(MAX_EVENTS),
                },
                headers={"Authorization": f"Bearer {token}"},
            )
            if answer.status_code == 401:
                await self.accounts.refused(identity, "outlook")
            answer.raise_for_status()
            body = answer.json()
            items = body["value"]
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            raise Unavailable from None
        if not isinstance(items, list):
            raise Unavailable
        return items, "@odata.nextLink" in body
