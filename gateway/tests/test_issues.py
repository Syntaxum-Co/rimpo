"""Creating GitHub issues that an administrator approved, with a fake GitHub."""

import json
import logging
from datetime import timedelta

import httpx
import pytest
import pytest_asyncio
from conftest import ALICE, BOB, CAROL, ROOM
from test_approvals import decide, pending, session
from test_connections import PATH, Setup, read
from test_connections import setup as connected  # noqa: F401
from test_network_tools import WEATHER

from rimpo_gateway import issues as issues_module
from rimpo_gateway.connections import signed
from rimpo_gateway.github import MAX_ISSUE_BODY, without_mentions
from rimpo_gateway.integrations import STEPS_KEY
from rimpo_gateway.issues import ISSUE_KEY
from rimpo_gateway.visible_text import visible

pytestmark = pytest.mark.asyncio

LINE = "Asked for by alice:test, through an agent in rimpo."
URL = "https://github.com/acme/api/issues/41"


def create(**changes):
    return {
        "tool": "create_issue",
        "connection": "product",
        "repository": "ACME/api",
        "title": "Login fails on Android",
        "body": "It stops at the **password** step.",
        "labels": ["bug"],
        **changes,
    }


class Issues:
    """The setup of the read tests, with writing turned on."""

    def __init__(self, setup: Setup):
        self.setup = setup
        self.gateway = setup.gateway
        self.posts = []
        self.answer = httpx.Response(201, json={"number": 41})
        self.minted = None
        setup.github.on_request = self.on_request

    def on_request(self, request):
        if request.url.path == "/repos/acme/api/issues" and request.method == "POST":
            token = request.headers["Authorization"].removeprefix("Bearer ")
            assert token.startswith("github_pat_") or token in self.setup.github.tokens
            self.posts.append(json.loads(request.content))
            if isinstance(self.answer, Exception):
                raise self.answer
            return self.answer
        if request.method == "POST":
            # Give what was asked for, as GitHub does.
            asked = json.loads(request.content)
            self.setup.github.minted = self.minted or {
                "permissions": asked["permissions"],
                "repositories": [
                    {"full_name": f"acme/{name}"} for name in asked["repositories"]
                ],
            }
        return None

    async def tick(self):
        await self.gateway.worker.issues.tick()

    async def approve(self, call=None, **options):
        body = await self.setup.ask(call or create(), **options)
        assert "waiting for an administrator" in body, body
        (request,) = await pending(self.gateway)
        assert (await decide(self.gateway, request["id"])).status_code == 200
        return request

    @property
    def results(self):
        return [
            (content[ISSUE_KEY], content)
            for _, _, content in self.gateway.matrix.sent
            if ISSUE_KEY in content
        ]

    async def outcomes(self):
        return [
            entry["outcome"]
            for entry in await self.setup.audit()
            if entry["action"] == "connection.write"
        ]


@pytest_asyncio.fixture
async def issues(connected):  # noqa: F811
    issues = Issues(connected)
    response = await connected.save(create_issues=True, repositories=["acme/api"])
    assert response.status_code == 200, response.text
    return issues


async def test_an_approved_issue_is_posted_once_as_shown(issues):
    request = await issues.approve()
    assert issues.setup.github.requests == []
    assert request["tool_name"] == "Product code: create issue"
    assert (request["risk"], request["automatic"]) == ("high", True)
    shown = request["parameters"]
    assert shown == {
        "connection": "product",
        "operation": "create_issue",
        "repository": "acme/api",
        "title": "Login fails on Android",
        "body": f"{LINE}\n\nIt stops at the **password** step.",
        "labels": ["bug"],
    }
    # The room learns who asked, and nothing of the text until it is on GitHub.
    assert "password" not in json.dumps(
        [c for _, _, c in issues.gateway.matrix.sent if STEPS_KEY in c]
        + issues.gateway.matrix.requests
    )
    assert issues.gateway.matrix.requests[-1]["automatic"] is True
    # It is not offered to the model as a call to repeat.
    await issues.setup.ask(read(number=9))
    assert "approved_calls" not in "".join(p for _, p in issues.gateway.provider.calls)


async def test_the_result_is_posted_with_its_link(issues):
    request = await issues.approve()
    await issues.tick()
    await issues.tick()
    shown = request["parameters"]
    assert issues.posts == [{name: shown[name] for name in ("title", "body", "labels")}]
    # A token of its own: one repository, and writing issues only.
    assert issues.setup.github.mints[-2:-1] == [
        {
            "repositories": ["api"],
            "permissions": {"issues": "write", "metadata": "read"},
        }
    ]
    assert issues.setup.connections.github.minted == {}
    ((result, content),) = issues.results
    assert result == {
        "version": 1,
        "status": "created",
        "repository": "acme/api",
        "number": 41,
    }
    assert content["body"] == f"Issue created: {URL}"
    assert content["m.relates_to"] == {"m.in_reply_to": {"event_id": "$ask1"}}
    assert await issues.outcomes() == ["ok", "started"]

    # The same text again is not posted again, and the link is given instead.
    assert URL in await issues.setup.ask(create())
    assert await pending(issues.gateway) == []
    assert len(issues.posts) == 1


@pytest.mark.parametrize(
    ("call", "reason"),
    [
        (create(repository="acme/secret"), "not connected"),
        (create(repository="acme/.."), "invalid tool arguments"),
        (create(connection="other"), "connection unavailable"),
        (create(title=" "), "invalid tool arguments"),
        (create(title="a\nb"), "invalid tool arguments"),
        (create(title="x" * 257), "invalid tool arguments"),
        # Too long is refused. It is never cut without saying so.
        (create(body="x" * MAX_ISSUE_BODY), "invalid tool arguments"),
        (create(assignees=["mona"]), "invalid tool arguments"),
        (create(body=f"Use ghp_{'x' * 36}"), "password, key or token"),
        (create(body="Authorization: Bearer abcdef"), "password, key or token"),
    ],
)
async def test_what_cannot_be_approved_is_refused(issues, call, reason):
    assert reason in await issues.setup.ask(call)
    assert await pending(issues.gateway) == []


async def test_writing_is_off_until_an_administrator_turns_it_on(issues):
    assert (await issues.setup.save()).json()["connection"]["create_issues"] is False
    assert "tool action disabled" in await issues.setup.ask(create())
    # Also when another connection of the same room may write.
    http = issues.gateway.http
    (issues.setup.keys / "other.pem").write_text(
        (issues.setup.keys / "product.pem").read_text()
    )
    other = await http.put(
        "/v1/workspace/connections/other",
        headers=session("admin"),
        json=issues.setup.config(id="other", create_issues=True),
    )
    assert other.status_code == 200
    assert "may not create issues" in await issues.setup.ask(create())
    assert await pending(issues.gateway) == []


async def test_only_the_approved_contents_are_posted(issues):
    await issues.approve()
    # Another text is another request, and the approval doesn't serve for it.
    assert "waiting" in await issues.setup.ask(create(body="Something else"))
    assert "waiting" in await issues.setup.ask(create(), sender=BOB)
    await issues.tick()
    assert [post["body"] for post in issues.posts] == [
        f"{LINE}\n\nIt stops at the **password** step."
    ]
    assert len(await pending(issues.gateway)) == 2


@pytest.mark.parametrize("change", ["disable", "delete", "same", "no_writes", "denied"])
async def test_a_change_before_the_attempt_ends_it(issues, change):
    if change == "denied":
        await issues.setup.ask(create())
        (request,) = await pending(issues.gateway)
        await decide(issues.gateway, request["id"], "deny")
    else:
        await issues.approve()
    if change == "delete":
        await issues.gateway.http.delete(PATH, headers=session("admin"))
    elif change != "denied":
        await issues.setup.save(
            enabled=change != "disable", create_issues=change != "no_writes"
        )
    await issues.tick()
    assert issues.setup.github.requests == []


async def test_people_and_approvers_are_checked_again(issues, monkeypatch):
    await issues.approve()
    admins = issues.gateway.http._transport.app.state.workspace_admins
    monkeypatch.setattr(
        issues.gateway.http._transport.app.state, "workspace_admins", {CAROL}
    )
    await issues.tick()
    assert issues.setup.github.requests == []
    monkeypatch.setattr(
        issues.gateway.http._transport.app.state, "workspace_admins", admins
    )
    issues.gateway.matrix.members[ROOM].discard(ALICE)
    await issues.tick()
    issues.gateway.matrix.members[ROOM].add(ALICE)
    await issues.tick()
    assert issues.setup.github.requests == []


async def test_encryption_turned_on_meanwhile_stops_it(issues):
    await issues.approve()
    issues.gateway.matrix.encrypted.add(ROOM)
    await issues.tick()
    assert issues.setup.github.requests == []


async def test_revoked_while_getting_a_token_nothing_is_posted(issues):
    await issues.approve()
    records = issues.setup.connections.records
    github = issues.setup.connections.github
    mint = github.mint

    async def revoke(*arguments):
        answer = await mint(*arguments)
        await records.delete("product")
        return answer

    github.mint = revoke
    await issues.tick()
    assert issues.posts == []
    ((result, _),) = issues.results
    assert result["status"] == "failed" and "revoked" in result["reason"]


async def test_a_crash_after_github_took_it_never_posts_again(issues, monkeypatch):
    await issues.approve()

    async def crash(*_, **__):
        raise KeyboardInterrupt

    # The process ends between GitHub's answer and writing it down.
    finish = issues.gateway.store.issues.finish
    monkeypatch.setattr(issues.gateway.store.issues, "finish", crash)
    with pytest.raises(KeyboardInterrupt):
        await issues.tick()
    monkeypatch.setattr(issues.gateway.store.issues, "finish", finish)
    assert len(issues.posts) == 1

    # It may still be under way in another process, so nothing is said at first.
    await issues.tick()
    assert issues.results == []
    assert "may already exist" in await issues.setup.ask(create())

    monkeypatch.setattr(issues_module, "ABANDONED_AFTER", timedelta())
    await issues.tick()
    await issues.tick()
    ((result, content),) = issues.results
    assert result == {"version": 1, "status": "unknown", "repository": "acme/api"}
    assert "may or may not have been created" in content["body"]
    assert "may already exist" in await issues.setup.ask(create())
    assert await pending(issues.gateway) == []
    assert len(issues.posts) == 1
    assert await issues.outcomes() == ["unknown", "started"]


@pytest.mark.parametrize(
    "answer",
    [
        httpx.ReadTimeout("late"),
        httpx.RemoteProtocolError("gone"),
        httpx.Response(502),
        httpx.Response(408),
        httpx.Response(201, text="<html>"),
    ],
)
async def test_an_unknown_outcome_is_said_and_not_retried(issues, answer):
    issues.answer = answer
    await issues.approve()
    await issues.tick()
    await issues.tick()
    assert len(issues.posts) == 1
    assert [result["status"] for result, _ in issues.results] == ["unknown"]
    assert await issues.outcomes() == ["unknown", "started"]
    assert "may already exist" in await issues.setup.ask(create())


@pytest.mark.parametrize(
    ("answer", "reason"),
    [
        (httpx.ConnectError("no route"), "could not be reached"),
        (httpx.Response(403, json={"message": "secret words"}), "may not write"),
        (httpx.Response(422, json={"message": "secret words"}), "status 422"),
        (httpx.Response(429, headers={"Retry-After": "1"}), "request limit"),
        (
            httpx.Response(307, headers={"Location": "https://evil.example/"}),
            "repository moved",
        ),
    ],
)
async def test_a_refusal_can_be_asked_for_again(issues, answer, reason):
    issues.answer = answer
    await issues.approve()
    await issues.tick()
    ((result, content),) = issues.results
    assert result["status"] == "failed" and reason in result["reason"]
    assert "secret words" not in json.dumps(content)
    assert await issues.outcomes() == ["failed", "started"]
    # With an approval of its own.
    issues.setup.connections.github.limited.clear()
    issues.answer = httpx.Response(201, json={"number": 42})
    await issues.tick()
    assert len(issues.posts) == 1
    await issues.approve()
    await issues.tick()
    assert issues.results[-1][0]["number"] == 42


async def test_two_approvals_of_the_same_text_post_it_once(issues):
    """A restart changes the key of the digests, so the first request isn't recognized."""
    approvals = issues.gateway.store.approvals
    await issues.setup.ask(create())
    approvals.key = b"another"
    await issues.setup.ask(create())
    requests = await pending(issues.gateway)
    assert len(requests) == 2
    for request in requests:
        assert (await decide(issues.gateway, request["id"])).status_code == 200
    await issues.tick()
    assert len(issues.posts) == 1
    assert sorted(result["status"] for result, _ in issues.results) == [
        "created",
        "failed",
    ]


async def test_the_result_is_told_once_the_homeserver_is_back(issues):
    await issues.approve()
    post = issues.gateway.worker.tool_calls.post

    async def fail(*_):
        return None

    issues.gateway.worker.tool_calls.post = fail
    await issues.tick()
    assert len(issues.posts) == 1 and issues.results == []
    issues.gateway.worker.tool_calls.post = post
    await issues.tick()
    await issues.tick()
    assert len(issues.results) == 1


async def test_nothing_read_earlier_can_lead_to_an_issue(issues):
    issues.setup.github.on_request = lambda request: None
    await issues.setup.approve(read())
    body = await issues.setup.ask(read(), create())
    assert "not available after reading a connected service" in body

    tool_id = await issues.gateway.publish(WEATHER)
    weather = {"tool": "execute_tool", "id": tool_id, "arguments": {"city": "Olinda"}}
    await issues.setup.approve(weather)
    body = await issues.setup.ask(weather, create())
    assert "not available after a tool read from the network" in body
    assert await pending(issues.gateway) == []


@pytest.mark.parametrize(
    "extra",
    [
        {"permissions": {"issues": "write", "contents": "write"}},
        {"permissions": {"issues": "write", "contents": "admin"}},
        {
            "permissions": {"issues": "write"},
            "repositories": [{"full_name": "acme/web"}],
        },
    ],
)
async def test_a_write_token_that_can_do_more_is_not_used(issues, extra):
    issues.minted = {"repositories": [{"full_name": "acme/api"}], **extra}
    await issues.approve()
    await issues.tick()
    assert issues.posts == []
    assert "more access" in issues.results[0][0]["reason"]


async def test_reads_never_use_the_write_token(issues):
    keys = issues.setup.keys
    (keys / "product.token").write_text("github_pat_read" + "x" * 30)
    without = await issues.setup.save(github_app=None, create_issues=True)
    assert without.status_code == 422 and "write credential" in without.text
    (keys / "product.write.token").write_text("ghp_" + "x" * 36)
    assert (
        await issues.setup.save(github_app=None, create_issues=True)
    ).status_code == 422
    (keys / "product.write.token").write_text("github_pat_write" + "x" * 30)
    assert (
        await issues.setup.save(github_app=None, create_issues=True)
    ).status_code == 200
    await issues.setup.approve(read())
    await issues.setup.ask(read())
    await issues.approve()
    await issues.tick()
    used = [
        (request.method, request.headers["Authorization"][18:22])
        for request in issues.setup.github.requests
    ]
    assert used == [("GET", "read"), ("POST", "writ")]


async def test_no_secret_reaches_logs_or_storage(issues, caplog):
    caplog.set_level(logging.DEBUG)
    await issues.approve()
    await issues.tick()
    database = issues.gateway.store.jobs.database
    stored = [
        str(document)
        for name in await database.list_collection_names()
        async for document in database[name].find()
    ]
    seen = "\n".join([caplog.text, str(issues.gateway.matrix.sent), *stored])
    for request in issues.setup.github.requests:
        assert request.headers["Authorization"].removeprefix("Bearer ") not in seen
    ours = [r.getMessage() for r in caplog.records if r.name.startswith("rimpo")]
    assert "password" not in "\n".join(ours)


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("cc @mona and @acme/team", "cc @ mona and @ acme/team"),
        ("_@mona_ (@mona) **@mona**", "_@ mona_ (@ mona) **@ mona**"),
        ("&#64;mona &#x40;mona &commat;mona", "&#64; mona &#x40; mona &commat; mona"),
        ("@&#109;ona", "@ &#109;ona"),
        ("mail a@example.org at 5 @ noon", "mail a@example.org at 5 @ noon"),
    ],
)
async def test_mentions_do_not_reach_anyone(text, expected):
    assert without_mentions(text) == expected
    assert without_mentions(expected) == expected


async def test_text_shows_everything_it_has():
    assert visible("a\u200bb\u202ec\u2066d\U000e0041\x00\u3164\ud800") == "abcd"
    assert visible("one\r\ntwo\tthree") == "one\ntwo\tthree"
    # Emoji and scripts that need a joiner keep it. Long runs could hide a message.
    family = "👨‍👩‍👧 ❤️‍🔥 می‌خواهم"
    assert visible(family) == family
    assert visible("a \u200d\u200cb") == "a b"
    assert visible("a" + "\ufe0f\u200d" * 9 + "b") == "a\ufe0f\u200db"


async def test_who_asked_is_always_on_top():
    once = signed("Text", ALICE)
    assert once == f"{LINE}\n\nText"
    assert signed(once, ALICE) == once
    assert signed("", ALICE) == LINE
    assert signed(once, BOB).startswith("Asked for by bob:test")
