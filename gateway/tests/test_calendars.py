"""A person's own calendars: who gets connected, what is read, and what reaches a provider."""

import json
import re
from datetime import timedelta
from pathlib import Path
from string import Formatter
from urllib.parse import parse_qs, urlsplit

import httpx
import httpx2
import pytest
import pytest_asyncio
from conftest import HELPER, ROOM

from rimpo_gateway.calendars import accounts as accounts_module
from rimpo_gateway.calendars.accounts import (
    CalendarAccounts,
    CalendarSettings,
    Vault,
    google,
    outlook,
)
from rimpo_gateway.calendars.events import Calendars
from rimpo_gateway.calendars.page import TEXTS
from rimpo_gateway.models import Completion

pytestmark = pytest.mark.asyncio

DAYS = {"first": "2026-12-23", "last": "2026-12-24", "zone": "America/Sao_Paulo"}
QUESTION = "Am I free after lunch?"
READ_GOOGLE = "https://www.googleapis.com/auth/calendar.events.readonly"

GOOGLE_EVENTS = [
    {
        "id": "1",
        "summary": "Planning",
        "description": "PRIVATE NOTES",
        "location": "Room 2",
        "start": {"dateTime": "2026-12-23T14:00:00-03:00"},
        "end": {"dateTime": "2026-12-23T15:00:00-03:00"},
        "attendees": [{"email": "guest@example.org", "responseStatus": "accepted"}],
        "conferenceUrl": "https://meet.example.org/private",
        "status": "confirmed",
    },
    {
        "summary": "Holiday",
        "start": {"date": "2026-12-24"},
        "end": {"date": "2026-12-25"},
        "availability": "AVAILABILITY_FREE",
    },
    {
        "summary": "Declined",
        "start": {"dateTime": "2026-12-23T16:00:00-03:00"},
        "end": {"dateTime": "2026-12-23T17:00:00-03:00"},
        "attendees": [{"self": True, "responseStatus": "declined"}],
    },
]
OUTLOOK_EVENTS = [
    {
        "subject": "Client call",
        "start": {"dateTime": "2026-12-23T12:30:00.0000000", "timeZone": "UTC"},
        "end": {"dateTime": "2026-12-23T13:00:00.0000000", "timeZone": "UTC"},
        "isAllDay": False,
        "location": {"displayName": "Teams"},
        "showAs": "tentative",
    },
    {
        "subject": "Cancelled",
        "isCancelled": True,
        "start": {"dateTime": "2026-12-23T12:30:00.0000000", "timeZone": "UTC"},
        "end": {"dateTime": "2026-12-23T13:00:00.0000000", "timeZone": "UTC"},
    },
]


class Outside:
    """Google and Microsoft: their sign-in, Google's MCP server and Microsoft Graph."""

    def __init__(self):
        self.requests = []
        self.scope = {"google": READ_GOOGLE, "outlook": "Calendars.ReadBasic"}
        self.refresh_error = None
        self.refreshed = 0
        self.google_events = GOOGLE_EVENTS
        self.outlook_status = 200
        self.calls = []

    def __call__(self, request):
        self.requests.append(request)
        url = str(request.url)
        if url.startswith("https://graph.microsoft.com/v1.0/me/calendarView?"):
            assert request.headers["Authorization"].startswith("Bearer access-outlook")
            return httpx.Response(self.outlook_status, json={"value": OUTLOOK_EVENTS})
        body = {k: v[0] for k, v in parse_qs(request.content.decode()).items()}
        if url == "https://oauth2.googleapis.com/revoke":
            return httpx.Response(200)
        service = "google" if "google" in url else "outlook"
        assert url in (
            "https://oauth2.googleapis.com/token",
            "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        )
        assert body["client_secret"] == f"secret-{service}"
        if body["grant_type"] == "refresh_token":
            if self.refresh_error:
                return httpx.Response(400, json={"error": self.refresh_error})
            self.refreshed += 1
        else:
            assert len(body["code_verifier"]) >= 43
        return httpx.Response(
            200,
            json={
                "access_token": f"access-{service}-{self.refreshed}",
                "refresh_token": f"refresh-{service}-{self.refreshed}",
                "expires_in": 3600,
                "scope": self.scope[service],
            },
        )

    async def resolve(self, host, port):
        assert (host, port) == ("calendarmcp.googleapis.com", 443)
        return ["93.184.215.14"]

    def mcp(self, request):
        assert request.headers["Authorization"].startswith("Bearer access-google")
        if request.method == "DELETE":
            return httpx2.Response(204)
        message = json.loads(request.content)
        if "id" not in message:
            return httpx2.Response(202)
        if message["method"] == "initialize":
            result = {
                "protocolVersion": message["params"]["protocolVersion"],
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "calendar", "version": "1"},
            }
        else:
            assert message["method"] == "tools/call"
            self.calls.append(message["params"])
            data = {"events": self.google_events}
            result = {
                "content": [{"type": "text", "text": json.dumps(data)}],
                "structuredContent": data,
            }
        return httpx2.Response(
            200, json={"jsonrpc": "2.0", "id": message["id"], "result": result}
        )


class Person:
    def __init__(self, gateway, outside):
        self.gateway = gateway
        self.outside = outside
        self.asked = []
        self.said = '{"text": "You are busy until 15:00.", "from": [2]}'

        async def answer(agent, prompt):
            self.asked.append((agent, json.loads(prompt)))
            return Completion(text=self.said, prompt_tokens=10, completion_tokens=5)

        gateway.provider.answer = answer

    async def request(self, method, path, body=None, user="alice"):
        return await self.gateway.http.request(
            method,
            f"/v1/workspace{path}",
            headers={"Authorization": f"Bearer {user}"} if user else {},
            json=body,
        )

    async def sign_in(self, service="google", user="alice", language="en", **query):
        """Through the service and back: the page that the browser ends on."""
        started = await self.request(
            "POST", f"/calendars/{service}/sign-in", {"language": language}, user
        )
        assert started.status_code == 200, started.text
        self.address = started.json()["url"]
        asked = {k: v[0] for k, v in parse_qs(urlsplit(self.address).query).items()}
        return await self.gateway.http.get(
            "/v1/workspace/calendars/callback",
            params={"state": asked["state"], **(query or {"code": "granted"})},
        )

    @staticmethod
    def code(page) -> str:
        return re.search(r"class=code>([A-Z0-9]{4}-[A-Z0-9]{4})<", page.text)[1]

    async def finish(self, code, service="google", user="alice"):
        return await self.request(
            "POST", f"/calendars/{service}/code", {"code": code}, user
        )

    async def connect(self, service="google", user="alice"):
        done = await self.finish(
            self.code(await self.sign_in(service, user)), service, user
        )
        assert done.status_code == 204, done.text

    async def events(self, user="alice", **changes):
        return await self.request(
            "POST", "/calendars/events", {**DAYS, **changes}, user
        )

    async def ask(self, user="alice", **changes):
        return await self.request(
            "POST",
            f"/rooms/{ROOM}/calendar/question",
            {**DAYS, "agent": HELPER, "question": QUESTION, **changes},
            user,
        )

    async def send(self, identifier, user="alice", **changes):
        return await self.request(
            "POST",
            f"/rooms/{ROOM}/calendar/{identifier}/send",
            {**DAYS, "question": QUESTION, "language": "pt-BR", **changes},
            user,
        )


@pytest_asyncio.fixture
async def person(gateway, monkeypatch):
    await gateway.configure()
    outside = Outside()
    async with httpx.AsyncClient(transport=httpx.MockTransport(outside)) as http:
        settings = CalendarSettings(
            "https://chat.test/rimpo-gateway",
            Vault("k" * 32),
            {
                "google": google("id-google", "secret-google"),
                "outlook": outlook("id-outlook", "secret-outlook", "common"),
            },
        )
        gateway.worker.calendars = Calendars(
            CalendarAccounts(gateway.store.calendars, settings, http),
            http,
            lambda: httpx2.MockTransport(outside.mcp),
            outside.resolve,
        )
        yield Person(gateway, outside)


async def stored(person) -> str:
    records = person.gateway.store.calendars
    return str(
        [item async for item in records.accounts.find()]
        + [item async for item in records.sign_ins.find()]
    )


# --- Signing in


@pytest.mark.parametrize(
    "service, host, scope",
    [
        ("google", "accounts.google.com", READ_GOOGLE),
        (
            "outlook",
            "login.microsoftonline.com",
            "offline_access https://graph.microsoft.com/Calendars.ReadBasic",
        ),
    ],
)
async def test_signing_in_asks_only_to_read(person, service, host, scope):
    await person.connect(service)
    address = urlsplit(person.address)
    query = {k: v[0] for k, v in parse_qs(address.query).items()}
    assert (address.scheme, address.hostname) == ("https", host)
    assert query["scope"] == scope and query["code_challenge_method"] == "S256"
    assert (
        query["redirect_uri"]
        == "https://chat.test/rimpo-gateway/v1/workspace/calendars/callback"
    )
    listed = (await person.request("GET", "/calendars")).json()
    assert {c["service"]: c["connected"] for c in listed} == {
        "google": service == "google",
        "outlook": service == "outlook",
    }
    # Only for that person.
    others = (await person.request("GET", "/calendars", user="bob")).json()
    assert not any(c["connected"] for c in others)
    assert "refresh-" not in await stored(person)


async def test_a_link_sent_to_someone_else_does_not_give_away_their_calendar(person):
    # Bob starts, and Alice opens his link and allows the access.
    page = await person.sign_in(user="bob")
    # The page names Bob, and the code does nothing in Alice's own account.
    assert "@bob:" in page.text
    assert (await person.finish(person.code(page))).status_code == 422
    # Bob has no code, and can't try them all.
    for _ in range(6):
        assert (await person.finish("AAAA-AAAA", user="bob")).status_code == 422
    assert (await person.finish(person.code(page), user="bob")).status_code == 422
    listed = (await person.request("GET", "/calendars", user="bob")).json()
    assert not any(c["connected"] for c in listed)


async def test_a_code_is_forgiving_in_form_and_works_once(person):
    code = person.code(await person.sign_in())
    typed = f" {code.lower().replace('-', ' ')} "
    assert (await person.finish(typed)).status_code == 204
    assert (await person.finish(typed)).status_code == 422


async def test_a_return_that_grants_nothing_connects_nothing(person):
    refused = await person.sign_in(error="access_denied")
    assert refused.status_code == 400 and "class=code" not in refused.text
    # The permission was unticked.
    person.outside.scope["google"] = "openid"
    unticked = await person.sign_in()
    assert unticked.status_code == 400 and "class=code" not in unticked.text
    unknown = await person.gateway.http.get(
        "/v1/workspace/calendars/callback", params={"state": "x", "code": "y"}
    )
    assert unknown.status_code == 400
    assert not (await person.request("GET", "/calendars")).json()[0]["connected"]


async def test_the_return_works_once_and_not_late(person, monkeypatch):
    await person.sign_in()
    state = parse_qs(urlsplit(person.address).query)["state"][0]
    again = await person.gateway.http.get(
        "/v1/workspace/calendars/callback", params={"state": state, "code": "granted"}
    )
    assert again.status_code == 400
    monkeypatch.setattr(accounts_module, "SIGN_IN_FOR", timedelta(seconds=-1))
    assert (await person.sign_in()).status_code == 400


async def test_the_page_is_closed_and_escapes_what_it_shows(person):
    page = await person.sign_in(language="pt-BR")
    assert "Quase lá" in page.text and page.headers["cache-control"] == "no-store"
    assert page.headers["referrer-policy"] == "no-referrer"
    assert "default-src 'none'" in page.headers["content-security-policy"]
    from rimpo_gateway.calendars.page import page as render

    assert b"<b>" not in render("en", "@<b>:x", "ABCDEFGH").body


async def test_only_people_with_a_session_have_calendars(person):
    for user, status in ((None, 401), ("helper", 403)):
        assert (
            await person.request("GET", "/calendars", user=user)
        ).status_code == status
        assert (await person.events(user=user)).status_code == status


# --- Reading


async def test_events_of_both_calendars_come_in_order_without_their_details(person):
    await person.connect("google")
    await person.connect("outlook")
    answered = await person.events()
    assert answered.status_code == 200, answered.text
    assert answered.headers["cache-control"] == "no-store"
    agenda = answered.json()
    assert agenda["events"] == [
        {
            "service": "outlook",
            "title": "Client call",
            "start": "2026-12-23T09:30:00-03:00",
            "end": "2026-12-23T10:00:00-03:00",
            "place": "Teams",
            "free": False,
            "tentative": True,
        },
        {
            "service": "google",
            "title": "Planning",
            "start": "2026-12-23T14:00:00-03:00",
            "end": "2026-12-23T15:00:00-03:00",
            "place": "Room 2",
            "free": False,
            "tentative": False,
        },
        {
            "service": "google",
            "title": "Holiday",
            "first_day": "2026-12-24",
            "last_day": "2026-12-24",
            "place": "",
            "free": True,
            "tentative": False,
        },
    ]
    assert not agenda["more"] and agenda["unavailable"] == []
    assert person.outside.calls == [
        {
            "name": "list_events",
            "arguments": {
                "startTime": "2026-12-23T00:00:00",
                "endTime": "2026-12-25T00:00:00",
                "timeZone": "America/Sao_Paulo",
                "orderBy": "startTime",
                "pageSize": 250,
            },
        }
    ]
    graph = person.outside.requests[-1].url.params
    assert graph["startDateTime"] == "2026-12-23T00:00:00-03:00"
    assert "Planning" not in await stored(person)


async def test_a_calendar_that_fails_is_named_and_the_other_still_shows(person):
    await person.connect("google")
    await person.connect("outlook")
    person.outside.outlook_status = 503
    agenda = (await person.events()).json()
    assert agenda["unavailable"] == ["outlook"]
    assert [e["title"] for e in agenda["events"]] == ["Planning", "Holiday"]
    # An answer about half of the calendars could be wrong.
    assert (await person.ask()).status_code == 502


async def test_access_taken_back_asks_to_sign_in_again(person):
    await person.connect()
    person.outside.refresh_error = "invalid_grant"
    agenda = (await person.events()).json()
    assert agenda["events"] == []
    assert agenda["calendars"][0] == {
        "service": "google",
        "connected": True,
        "sign_in_again": True,
    }
    asked = await person.ask()
    assert asked.status_code == 409 and asked.json()["detail"] == "sign in again"
    person.outside.refresh_error = None
    await person.connect()
    assert (await person.events()).json()["events"]


async def test_a_new_refresh_token_replaces_the_old_one(person):
    await person.connect("outlook")
    accounts = person.gateway.worker.calendars.accounts
    await person.events()
    assert person.outside.refreshed == 1
    # The access token is used again until it ends.
    await person.events()
    assert person.outside.refreshed == 1
    accounts.tokens.clear()
    await person.events()
    body = parse_qs(
        [r for r in person.outside.requests if r.method == "POST"][-1].content.decode()
    )
    assert body["refresh_token"] == ["refresh-outlook-1"]


async def test_disconnecting_forgets_and_tells_google(person):
    await person.connect("google")
    await person.connect("outlook")
    gone = await person.request("DELETE", "/calendars/google")
    assert gone.json() == {"revoked": True}
    revoked = person.outside.requests[-1]
    assert revoked.url == "https://oauth2.googleapis.com/revoke"
    assert b"refresh-google" in revoked.content
    # Microsoft has no way to do this for one app.
    assert (await person.request("DELETE", "/calendars/outlook")).json() == {
        "revoked": False
    }
    assert await stored(person) == "[]"
    assert (await person.events()).json()["events"] == []


@pytest.mark.parametrize(
    "changes",
    [
        {"last": "2026-12-22"},
        {"last": "2027-02-03"},
        {"zone": "Nowhere/Land"},
        {"zone": "../../etc/passwd"},
        {"extra": 1},
    ],
)
async def test_invalid_days(person, changes):
    await person.connect()
    assert (await person.events(**changes)).status_code == 422
    assert person.outside.calls == []


# --- Asking


async def test_a_question_goes_after_confirming_and_comes_back_to_the_person(person):
    await person.connect("google")
    preview = await person.ask()
    assert preview.status_code == 200, preview.text
    shown = preview.json()
    assert shown["provider"] == "openrouter" and not shown["more"]
    assert [e["title"] for e in shown["events"]] == ["Planning", "Holiday"]
    assert person.asked == []

    person.said = (
        '{"text": "You have planning until 15:00.", "from": [1]}\n'
        '{"text": "After that you are free.", "from": []}\n'
        '{"text": "Lunch with Bob.", "from": [9]}'
    )
    answered = await person.send(shown["id"])
    assert answered.status_code == 200, answered.text
    points = answered.json()["points"]
    # The last line names an event that doesn't exist.
    assert [(p["text"], [e["title"] for e in p["events"]]) for p in points] == [
        ("You have planning until 15:00.", ["Planning"]),
        ("After that you are free.", []),
    ]
    agent, material = person.asked[0]
    assert agent.system_prompt.endswith("the code pt-BR.")
    assert material["question"] == QUESTION
    assert material["events"] == [
        {
            "n": 1,
            "title": "Planning",
            "start": "Wednesday 2026-12-23 14:00",
            "end": "Wednesday 2026-12-23 15:00",
            "place": "Room 2",
        },
        {
            "n": 2,
            "title": "Holiday",
            "from_day": "2026-12-24",
            "to_day": "2026-12-24",
            "free": True,
        },
    ]
    sent = json.dumps(material)
    assert "PRIVATE" not in sent and "guest@" not in sent and "meet." not in sent
    # Nothing in the room, and nothing of the calendar in the history.
    assert person.gateway.matrix.sent == []
    history = str(await person.gateway.store.history("helper"))
    assert "Planning" not in history and QUESTION not in history
    # Once.
    assert (await person.send(shown["id"])).status_code == 404


async def test_a_full_calendar_is_shown_but_not_all_sent(person):
    await person.connect()
    person.outside.google_events = [
        {**GOOGLE_EVENTS[0], "summary": f"Event {n}"} for n in range(300)
    ]
    # Six weeks, as a month is shown.
    agenda = (await person.events(last="2027-02-02")).json()
    assert len(agenda["events"]) == 250 and agenda["more"]
    preview = (await person.ask()).json()
    assert len(preview["events"]) == 100 and preview["more"]


async def test_only_what_was_confirmed_is_sent(person):
    await person.connect()
    first = (await person.ask()).json()["id"]
    changed = await person.send(first, question="What is my password?")
    assert changed.status_code == 409
    second = (await person.ask()).json()["id"]
    person.outside.google_events = GOOGLE_EVENTS[:1]
    moved = await person.send(second)
    assert moved.status_code == 409
    assert moved.json()["detail"] == "not what was confirmed"
    third = (await person.ask()).json()["id"]
    assert (await person.send(third, user="bob")).status_code == 404
    # Not through the other readings either.
    fourth = (await person.ask()).json()["id"]
    other = await person.request(
        "POST", f"/rooms/{ROOM}/reading/{fourth}/send", {"language": "en"}
    )
    assert other.status_code == 404
    assert person.asked == []


async def test_who_cannot_call_the_agent_cannot_ask(person):
    await person.connect(user="carol")
    assert (await person.ask(user="carol")).status_code == 403
    # No calendar yet.
    assert (await person.ask(user="bob")).status_code == 404
    assert person.asked == []


# --- Setting up


async def test_settings(tmp_path, monkeypatch):
    names = (
        "CALENDAR_URL",
        "CALENDAR_KEY_FILE",
        "GOOGLE_CLIENT_ID",
        "GOOGLE_CLIENT_SECRET_FILE",
        "OUTLOOK_CLIENT_ID",
        "OUTLOOK_CLIENT_SECRET_FILE",
    )
    for name in names:
        monkeypatch.delenv(f"RIMPO_{name}", raising=False)
    assert CalendarSettings.from_env() is None
    (tmp_path / "key").write_text("k" * 32)
    (tmp_path / "secret").write_text("s")
    monkeypatch.setenv("RIMPO_CALENDAR_URL", "https://chat.test/rimpo-gateway/")
    monkeypatch.setenv("RIMPO_CALENDAR_KEY_FILE", str(tmp_path / "key"))
    with pytest.raises(ValueError):
        CalendarSettings.from_env()
    monkeypatch.setenv("RIMPO_GOOGLE_CLIENT_ID", "id")
    with pytest.raises(ValueError):
        CalendarSettings.from_env()
    monkeypatch.setenv("RIMPO_GOOGLE_CLIENT_SECRET_FILE", str(tmp_path / "secret"))
    settings = CalendarSettings.from_env()
    assert list(settings.clients) == ["google"]
    assert settings.redirect.startswith("https://chat.test/rimpo-gateway/v1/")
    assert "'s'" not in repr(settings.clients)
    monkeypatch.setenv("RIMPO_CALENDAR_URL", "http://chat.test")
    with pytest.raises(ValueError):
        CalendarSettings.from_env()
    with pytest.raises(ValueError):
        outlook("id", "secret", "common/../evil")


async def test_a_sealed_token_opens_only_for_its_owner():
    vault = Vault("k" * 32)
    sealed = vault.seal("@alice:x", "token")
    assert vault.open("@alice:x", sealed) == "token"
    assert vault.open("@bob:x", sealed) is None
    assert Vault("o" * 32).open("@alice:x", sealed) is None


async def test_the_page_exists_in_every_language():
    locales = Path(__file__).parents[2] / "public" / "locales"
    assert set(TEXTS) == {path.stem for path in locales.glob("*.json")}
    for texts in TEXTS.values():
        assert all(texts)
        assert [f[1] for f in Formatter().parse(texts.account) if f[1]] == ["account"]
