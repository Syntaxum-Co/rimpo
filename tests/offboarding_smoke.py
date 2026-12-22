"""Remove a person from a space and its rooms, on desktop and phone, against a disposable server.

Uses the environment of tests/matrix_smoke.py (see HACKING.md). Each scenario makes its own space.
"""

import json
import os
import re
import urllib.error
import urllib.request
import uuid
from urllib.parse import quote, unquote

from playwright.sync_api import expect, sync_playwright

hs = os.environ["MATRIX_TEST_HOMESERVER"].rstrip("/")
web = os.environ.get("MATRIX_TEST_CLIENT", "http://127.0.0.1:3000").rstrip("/")
ADMIN = (os.environ["MATRIX_TEST_USER_1"], os.environ["MATRIX_TEST_PASSWORD_1"])
PERSON = (os.environ["MATRIX_TEST_USER_2"], os.environ["MATRIX_TEST_PASSWORD_2"])
DESKTOP = {"width": 1280, "height": 800}
PHONE = {"width": 390, "height": 844}

HIDE_DEV_TOOLS = """
document.addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style');
  style.textContent = '.tsqd-parent-container { display: none !important; }';
  document.head.appendChild(style);
});
"""


def esc(value):
    return quote(value, safe="")


def api(path, token=None, payload=None, method=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(
        hs + "/_matrix/client/v3" + path,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers=headers, method=method)
    with urllib.request.urlopen(request) as response:
        return json.load(response)


def api_login(user, password):
    return api("/login", payload={
        "type": "m.login.password",
        "identifier": {"type": "m.id.user", "user": user},
        "password": password,
    })


admin = api_login(*ADMIN)
person = api_login(*PERSON)


def refused(path, token):
    """The server's error code for a request it must turn down."""
    try:
        api(path, token, {})
    except urllib.error.HTTPError as error:
        return json.load(error)["errcode"]
    raise AssertionError(f"{path} was accepted")


def membership(room):
    path = f"/rooms/{esc(room)}/state/m.room.member/{esc(person['user_id'])}"
    return api(path, admin["access_token"])["membership"]


def can_write(room):
    try:
        api(f"/rooms/{esc(room)}/send/m.room.message/{uuid.uuid4().hex}", person["access_token"],
            {"msgtype": "m.text", "body": "still here"}, "PUT")
        return True
    except urllib.error.HTTPError as error:
        assert error.code == 403, error.code
        return False


class Team:
    """A space the admin runs, with the person in all of it:

    general and ops (a nested space) are open to the space's members, infra to those of ops,
    lobby to anyone, random by invite. board belongs to the person. secret does too, and the
    admin is not in it.
    """

    def __init__(self):
        self.name = f"Team {uuid.uuid4().hex[:6]}"
        self.space = self.create(admin, self.name, space=True)
        self.ops = self.create(admin, "Ops", space=True, open_to=self.space)
        self.general = self.create(admin, "general", open_to=self.space)
        self.random = self.create(admin, "random")
        self.lobby = self.create(admin, "lobby", preset="public_chat")
        self.infra = self.create(admin, "infra", open_to=self.ops)
        self.board = self.create(person, "board", other=admin)
        self.secret = self.create(person, "secret", other=None)
        for room in (self.ops, self.general, self.random, self.lobby, self.board, self.secret):
            self.add(self.space, room)
        self.add(self.ops, self.infra)
        self.managed = [self.space, self.ops, self.general, self.random, self.lobby, self.infra]
        api(f"/rooms/{esc(self.general)}/send/m.room.message/{uuid.uuid4().hex}",
            person["access_token"], {"msgtype": "m.text", "body": "Good morning"}, "PUT")

    @staticmethod
    def create(owner, name, space=False, open_to=None, other=person, preset="private_chat"):
        state = []
        if open_to:
            state.append({"type": "m.room.join_rules", "state_key": "", "content": {
                "join_rule": "restricted",
                "allow": [{"type": "m.room_membership", "room_id": open_to}]}})
        room = api("/createRoom", owner["access_token"], {
            "name": name, "preset": preset, "initial_state": state,
            "invite": [other["user_id"]] if other else [],
            **({"creation_content": {"type": "m.space"}} if space else {}),
        })["room_id"]
        if other:
            api(f"/join/{esc(room)}", other["access_token"], {})
        return room

    @staticmethod
    def add(space, room):
        api(f"/rooms/{esc(space)}/state/m.space.child/{esc(room)}", admin["access_token"],
            {"via": [admin["user_id"].split(":", 1)[1]]}, "PUT")


def new_page(browser, phone=False, color_scheme="light", locale="en-US"):
    context = browser.new_context(viewport=PHONE if phone else DESKTOP, locale=locale,
                                  color_scheme=color_scheme, has_touch=phone, is_mobile=phone,
                                  service_workers="block")

    def configure(route):
        original = route.fetch()
        route.fulfill(response=original, json={
            **original.json(), "homeserverList": [hs], "allowCustomHomeservers": False})

    context.route(web + "/config.json", configure)
    context.add_init_script(HIDE_DEV_TOOLS)
    page = context.new_page()
    page.on("pageerror", lambda error: print("page error:", error, flush=True))
    page.goto(web + "/login/")
    username = page.locator("input[name=usernameInput]")
    submit = page.locator("button[type=submit]")
    choose = page.get_by_role("button", name=re.compile("^(Sign in|Entrar)$"))
    expect(username.or_(choose).first).to_be_visible(timeout=30000)
    if not username.count():
        choose.first.click()
    username.fill(ADMIN[0])
    page.locator("input[name=passwordInput]").fill(ADMIN[1])
    submit.click()
    page.wait_for_url("**/home/", timeout=60000)
    return page


def shot(page, name):
    """Saves a screenshot when OFFBOARDING_SMOKE_SHOTS names a directory (local review only)."""
    directory = os.environ.get("OFFBOARDING_SMOKE_SHOTS")
    if directory:
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(directory, name + ".png"))


def open_profile(page, user):
    """From the avatar beside a message; the name beside it writes a mention instead."""
    page.locator(f'[data-user-id="{user["user_id"]}"]').first.click()


def open_removal(page, team, phone=False, shots=None):
    """From the person's profile in a room of the space to the list of places."""
    path = f"{web}/{esc(team.space)}/{esc(team.general)}/"
    if phone:
        page.goto(path + "info/")
        page.get_by_role("button", name=re.compile(PERSON[0], re.I)).last.click(timeout=60000)
    else:
        page.goto(path)
        message = page.get_by_text("Good morning", exact=True)
        expect(message).to_be_visible(timeout=60000)
        open_profile(page, person)
    entry = page.get_by_role("button", name="Remove from space and its rooms" if phone
                             else f"Remove from {team.name} and its rooms")
    expect(entry).to_be_visible()
    if shots:
        shot(page, shots + "-profile")
    entry.click()
    dialog = page.get_by_role("dialog", name=re.compile("^Remove "))
    expect(dialog.get_by_role("checkbox")).to_have_count(6, timeout=30000)
    return dialog


def remove_everywhere(browser):
    """All chosen rooms are left, the rooms out of reach are named, and nothing leads back."""
    team = Team()
    # What this exists for: leaving someone in the rooms is what removing from the space does.
    other = Team()
    api(f"/rooms/{esc(other.space)}/kick", admin["access_token"], {"user_id": person["user_id"]})
    assert can_write(other.general)

    page = new_page(browser)
    order = []
    page.on("request", lambda request: order.append(unquote(request.url.split("/rooms/")[1]))
            if request.method == "POST" and request.url.endswith("/kick") else None)
    dialog = open_removal(page, team)
    for checkbox in dialog.get_by_role("checkbox").all():
        expect(checkbox).to_be_checked()
    left = dialog.locator("[data-left-out]")
    expect(left).to_contain_text("board")
    expect(left).to_contain_text("You don’t have permission to remove people.")
    expect(left).to_contain_text("1 room whose name you can’t see")
    facts = dialog.locator("[data-expectations]")
    expect(facts).to_contain_text("They can rejoin on their own: lobby.")
    # A space left open lets them back into what its members can enter, and on from there.
    dialog.get_by_role("checkbox", name=re.compile(f"^{team.name}")).click()
    expect(facts).to_contain_text("They can rejoin on their own: general, lobby, Ops, and infra.")
    expect(dialog.get_by_role("button", name="Remove from 1 space and 4 rooms")).to_be_visible()
    dialog.get_by_role("button", name="Select all").click()

    dialog.get_by_role("button", name="Remove from 2 spaces and 4 rooms", exact=True).click()
    expect(dialog.get_by_role("status")).to_contain_text(
        "was removed from 2 spaces and 4 rooms.", timeout=30000)
    expect(dialog.locator("[data-left-out]")).to_contain_text("board")
    assert [membership(room) for room in team.managed] == ["leave"] * 6
    assert not any(can_write(room) for room in team.managed)
    assert can_write(team.board), "a room out of the admin's reach must be untouched"
    sent = [room.removesuffix("/kick") for room in order]
    assert sent[:2] == [team.space, team.ops] and sorted(sent) == sorted(team.managed), sent
    assert refused(f"/join/{esc(team.general)}", person["access_token"]) == "M_FORBIDDEN"
    api(f"/join/{esc(team.lobby)}", person["access_token"], {})  # as the dialog said
    dialog.get_by_role("button", name="Done").click()
    expect(dialog).to_have_count(0)


def failures_and_retry(browser):
    """A refusal doesn't stop the rest, a rate limit is waited out, and Try again finishes."""
    team = Team()
    page = new_page(browser)
    dialog = open_removal(page, team)
    cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
    calls = []

    def kick(route):
        room = unquote(route.request.url.split("/rooms/")[1].removesuffix("/kick"))
        if route.request.method == "OPTIONS":
            return route.continue_()
        calls.append(room)
        seen = calls.count(room)
        if room == team.random and seen == 1:
            return route.fulfill(status=403, headers=cors, json={
                "errcode": "M_FORBIDDEN", "error": "no"})
        if room == team.ops and seen == 1:
            return route.fulfill(status=429, headers=cors, json={
                "errcode": "M_LIMIT_EXCEEDED", "error": "slow down", "retry_after_ms": 2500})
        return route.continue_()

    page.route("**/kick", kick)
    dialog.get_by_role("button", name="Remove from 2 spaces and 4 rooms", exact=True).click()
    expect(dialog.get_by_role("status")).to_contain_text("The server asked to wait 3 s")
    shot(page, "desktop-light-waiting")
    expect(dialog.get_by_role("status")).to_contain_text("removed from 5 of 6", timeout=30000)
    expect(dialog.get_by_text("the server says you don’t have permission")).to_be_visible()
    shot(page, "desktop-light-failed")
    assert membership(team.random) == "join"
    dialog.get_by_role("button", name="Try again (1)").click()
    expect(dialog.get_by_role("status")).to_contain_text(
        "was removed from 2 spaces and 4 rooms.", timeout=30000)
    assert [membership(room) for room in team.managed] == ["leave"] * 6
    counts = {room: calls.count(room) for room in team.managed}
    assert counts == {**dict.fromkeys(team.managed, 1), team.random: 2, team.ops: 2}, counts


def stop_midway(browser):
    """Escape stops before the next room, says what is left, and Continue finishes."""
    team = Team()
    page = new_page(browser)
    dialog = open_removal(page, team)
    page.route("**/kick", lambda route: (
        page.wait_for_timeout(700) if route.request.method == "POST" else None, route.continue_()))
    dialog.get_by_role("button", name="Remove from 2 spaces and 4 rooms", exact=True).click()
    expect(dialog.locator('[data-step="done"]')).to_have_count(1, timeout=15000)
    page.keyboard.press("Escape")
    status = dialog.get_by_role("status")
    expect(status).to_contain_text(re.compile("Stopped. .* was removed from [1-3] of 6"),
                                   timeout=15000)
    done = dialog.locator('[data-step="done"]').count()
    page.wait_for_timeout(1500)
    assert [membership(room) for room in team.managed].count("leave") == done
    dialog.get_by_role("button", name=f"Continue ({6 - done})").click()
    expect(status).to_contain_text("was removed from 2 spaces and 4 rooms.", timeout=30000)
    assert [membership(room) for room in team.managed] == ["leave"] * 6


def block_from_returning(browser):
    """On the phone, with the block chosen: an open door or an invite doesn't let them back."""
    team = Team()
    page = new_page(browser, phone=True)
    dialog = open_removal(page, team, phone=True)
    block = dialog.get_by_role("switch")
    expect(block).not_to_be_checked()
    block.click()
    dialog.get_by_label("Reason (optional)").fill("Project ended")
    expect(dialog.locator("[data-expectations]")).to_contain_text(
        "They can’t come back until someone unbans them.")
    dialog.get_by_role("checkbox", name=re.compile("^random")).click()
    dialog.get_by_role(
        "button", name="Remove and block from 2 spaces and 3 rooms", exact=True).click()
    expect(dialog.get_by_role("status")).to_contain_text(
        "was removed from 2 spaces and 3 rooms.", timeout=30000)
    blocked = [room for room in team.managed if room != team.random]
    assert [membership(room) for room in blocked] == ["ban"] * 5
    assert membership(team.random) == "join", "an unselected room must be untouched"
    state = f"/rooms/{esc(team.lobby)}/state/m.room.member/{esc(person['user_id'])}"
    assert api(state, admin["access_token"])["reason"] == "Project ended"
    for room in blocked:
        assert refused(f"/join/{esc(room)}", person["access_token"]) == "M_BAD_STATE"
    # Back closes the sheet and stays on the screen under it.
    page.go_back()
    expect(dialog).to_have_count(0)
    assert page.url.endswith("/info/"), page.url


def close_while_running(browser):
    """Back on the phone closes the sheet and stops; it returns with what was done."""
    team = Team()
    page = new_page(browser, phone=True)
    dialog = open_removal(page, team, phone=True)
    page.route("**/kick", lambda route: (
        page.wait_for_timeout(700) if route.request.method == "POST" else None, route.continue_()))
    dialog.get_by_role("button", name="Remove from 2 spaces and 4 rooms", exact=True).click()
    expect(dialog.locator('[data-step="done"]')).to_have_count(1, timeout=15000)
    page.evaluate("history.back()")
    expect(dialog.get_by_role("status")).to_contain_text(
        re.compile("Stopped. .* was removed from [1-3] of 6"), timeout=15000)
    done = dialog.locator('[data-step="done"]').count()
    page.wait_for_timeout(1500)
    assert [membership(room) for room in team.managed].count("leave") == done
    dialog.get_by_role("button", name="Done").click()
    expect(dialog).to_have_count(0)


def not_offered(browser):
    """Never for oneself, nor for someone with the same role in the space."""
    team = Team()
    page = new_page(browser)
    page.goto(f"{web}/{esc(team.space)}/{esc(team.board)}/")
    api(f"/rooms/{esc(team.board)}/send/m.room.message/{uuid.uuid4().hex}",
        admin["access_token"], {"msgtype": "m.text", "body": "My own"}, "PUT")
    expect(page.get_by_text("My own", exact=True)).to_be_visible(timeout=60000)
    open_profile(page, admin)
    expect(page.get_by_role("button", name="Share", exact=True)).to_be_visible()
    entry = page.get_by_role("button", name=re.compile("and its rooms$"))
    expect(entry).to_have_count(0)
    page.keyboard.press("Escape")

    # Someone else's space: this account is a plain member there, as is a peer of the person.
    theirs = Team.create(person, f"Theirs {uuid.uuid4().hex[:6]}", space=True, other=admin)
    room = Team.create(admin, "shared")
    api(f"/rooms/{esc(theirs)}/state/m.space.child/{esc(room)}", person["access_token"],
        {"via": [admin["user_id"].split(":", 1)[1]]}, "PUT")
    api(f"/rooms/{esc(room)}/send/m.room.message/{uuid.uuid4().hex}", person["access_token"],
        {"msgtype": "m.text", "body": "Hello"}, "PUT")
    page.goto(f"{web}/{esc(theirs)}/{esc(room)}/")
    expect(page.get_by_text("Hello", exact=True)).to_be_visible(timeout=60000)
    open_profile(page, person)
    expect(page.get_by_role("button", name="Remove from room")).to_be_visible()
    expect(entry).to_have_count(0)


def leaving_can_fail(browser):
    """The leave prompt stays open and says so when the server refuses."""
    team = Team()
    page = new_page(browser)
    page.goto(f"{web}/{esc(team.space)}/{esc(team.random)}/")
    page.route("**/leave", lambda route: route.abort() if route.request.method == "POST"
               else route.continue_())
    header = page.locator("header").filter(has_text="random")
    expect(header).to_be_visible(timeout=60000)
    header.get_by_role("button").last.click()
    page.get_by_role("button", name=re.compile("^Leave room$", re.I)).click()
    prompt = page.locator("button[type=submit]").filter(has_text="Leave room")
    prompt.click()
    expect(page.get_by_text("Couldn’t leave the room. Try again.")).to_be_visible()
    shot(page, "desktop-light-leave-failed")
    page.unroute("**/leave")
    prompt.click()
    expect(prompt).to_have_count(0)


def screenshots(browser):
    """The review, running and result views in both themes, and once in Portuguese."""
    if not os.environ.get("OFFBOARDING_SMOKE_SHOTS"):
        return
    for phone in (False, True):
        for scheme in ("light", "dark"):
            team = Team()
            page = new_page(browser, phone=phone, color_scheme=scheme)
            name = f"{'phone' if phone else 'desktop'}-{scheme}"
            dialog = open_removal(page, team, phone=phone, shots=name)
            shot(page, name + "-review")
            dialog.get_by_role("switch").click()
            dialog.locator("[data-expectations]").evaluate(
                "(el) => el.scrollIntoView({ block: 'end' })")
            shot(page, name + "-review-end")
            page.route("**/ban", lambda route: page.wait_for_timeout(1200) or route.continue_())
            dialog.get_by_role("button", name=re.compile("^Remove and block")).click()
            expect(dialog.locator('[data-step="done"]')).to_have_count(2, timeout=15000)
            shot(page, name + "-running")
            expect(dialog.get_by_role("button", name="Done")).to_be_visible(timeout=30000)
            shot(page, name + "-result")
            page.context.close()


SCENARIOS = [remove_everywhere, failures_and_retry, stop_midway, block_from_returning,
             close_while_running, not_offered, leaving_can_fail, screenshots]

if __name__ == "__main__":
    only = os.environ.get("OFFBOARDING_SMOKE_ONLY")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel=os.environ.get("MATRIX_TEST_BROWSER_CHANNEL"),
            executable_path=os.environ.get("MATRIX_TEST_CHROMIUM"))
        for scenario in SCENARIOS:
            if only and scenario.__name__ != only:
                continue
            scenario(browser)
            for context in browser.contexts:
                context.close()
            print(f"{scenario.__name__} passed", flush=True)
        browser.close()
