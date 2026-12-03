"""Exercise the phone UI at 390 x 844 against a disposable Matrix homeserver.

Scenarios run in order, each in fresh browser contexts. Run after tests/matrix_smoke.py with the
same environment (see HACKING.md).
"""

import json
import os
import re
import time
import urllib.error
import urllib.request
import uuid
from urllib.parse import quote, unquote
from playwright.sync_api import expect, sync_playwright

hs = os.environ["MATRIX_TEST_HOMESERVER"].rstrip("/")
web = os.environ.get("MATRIX_TEST_CLIENT", "http://127.0.0.1:3000").rstrip("/")
users = [
    (os.environ["MATRIX_TEST_USER_1"], os.environ["MATRIX_TEST_PASSWORD_1"]),
    (os.environ["MATRIX_TEST_USER_2"], os.environ["MATRIX_TEST_PASSWORD_2"]),
]
PHONE = {"width": 390, "height": 844}
stamp = uuid.uuid4().hex[:6]
DESKTOP = {"width": 1280, "height": 800}

# Stands in for the Android activity's bridge so the bars messages the UI sends can be checked.
FAKE_ANDROID_BRIDGE = """
window.__rimpoUiMessages = [];
window.rimpoAndroidUi = { postMessage: (message) => window.__rimpoUiMessages.push(JSON.parse(message)) };
"""

# The dev server's TanStack Query button sits over the bottom-right corner (sheet actions).
HIDE_DEV_TOOLS = """
document.addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style');
  style.textContent = '.tsqd-parent-container { display: none !important; }';
  document.head.appendChild(style);
});
"""


def new_page(browser, viewport, client_config=None, color_scheme="light", locale="en-US"):
    # English labels by default: the client follows the device language (pt-BR included).
    context = browser.new_context(viewport=viewport, color_scheme=color_scheme, locale=locale)

    def configure(route):
        original = route.fetch()
        route.fulfill(response=original, json={
            **original.json(), "homeserverList": [hs],
            "allowCustomHomeservers": False, "allowRegistration": False,
            **(client_config or {}),
        })

    context.route(web + "/config.json", configure)
    context.add_init_script(FAKE_ANDROID_BRIDGE)
    context.add_init_script(HIDE_DEV_TOOLS)
    page = context.new_page()
    page.on("pageerror", lambda error: print("page error:", error, flush=True))
    return page


def api(path, token=None, payload=None, method=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(
        hs + "/_matrix/client/v3" + path,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers=headers,
        method=method,
    )
    with urllib.request.urlopen(request) as response:
        return json.load(response)


def api_login(user, password):
    return api("/login", payload={
        "type": "m.login.password",
        "identifier": {"type": "m.id.user", "user": user},
        "password": password,
    })


def login(page, user, password):
    page.goto(web + "/login/")
    username = page.locator("input[name=usernameInput]")
    # In English or in pt-BR, the device languages the scenarios use.
    sign_in = page.get_by_role("button", name=re.compile(
        "^(Sign in|" + re.escape(PT_BR["Auth"]["choose"]["login"]) + ")$"))
    # The server's sign-in choices come first, then the form.
    expect(username.or_(sign_in)).to_be_visible(timeout=30000)
    if sign_in.count():
        sign_in.click()
    username.fill(user, timeout=30000)
    page.locator("input[name=passwordInput]").fill(password)
    page.get_by_role("button", name="Login", exact=True).click()
    page.wait_for_url("**/home/", timeout=60000)


def history_index(page):
    return page.evaluate("window.history.state && window.history.state.idx")


def last_bars(page):
    return page.evaluate(
        "[...window.__rimpoUiMessages].reverse().find((m) => m.type === 'bars') || null"
    )


def css_hex(rgb):
    parts = [int(n) for n in re.findall(r"\d+", rgb)[:3]]
    return "#" + "".join(f"{n:02x}" for n in parts)


def shot(page, name):
    """Saves a screenshot when PHONE_SMOKE_SHOTS names a directory (local review only)."""
    directory = os.environ.get("PHONE_SMOKE_SHOTS")
    if directory:
        page.wait_for_timeout(500)  # let screen and sheet transitions settle
        page.screenshot(path=os.path.join(directory, name))


def shell_tabs(browser):
    user, password = users[0]
    page = new_page(browser, PHONE)
    login(page, user, password)
    expect(page.locator("body")).to_have_class(re.compile(r"\bphone-ui\b"))
    nav = page.get_by_role("navigation", name="Primary")
    for label in ("Chats", "Agents", "Activity"):
        # A tab with unread rooms is named "<label>, <n> unread".
        expect(nav.get_by_role("link", name=re.compile("^" + label))).to_be_visible()
        expect(nav.get_by_text(label, exact=True)).to_be_visible()

    # On tab roots the system navigation bar takes the content's background, under the pill.
    content = page.get_by_test_id("phone-screen")
    nav_color = css_hex(content.evaluate("(el) => getComputedStyle(el).backgroundColor"))
    expected_bars = {"type": "bars", "navColor": nav_color, "navLightIcons": False}
    for fresh_load in (False, True):
        if fresh_load:
            page.reload()
            expect(nav).to_be_visible(timeout=60000)
        page.wait_for_function("window.__rimpoUiMessages.some((m) => m.type === 'bars')")
        assert last_bars(page) == expected_bars, last_bars(page)
    page.emulate_media(color_scheme="dark")
    page.wait_for_function(
        "[...window.__rimpoUiMessages].reverse().find((m) => m.type === 'bars').navLightIcons"
    )
    dark_color = css_hex(content.evaluate("(el) => getComputedStyle(el).backgroundColor"))
    assert dark_color != nav_color
    assert last_bars(page) == {"type": "bars", "navColor": dark_color, "navLightIcons": True}
    page.emulate_media(color_scheme="light")

    home_index = history_index(page)
    nav.get_by_role("link", name=re.compile("^Agents")).click()
    page.wait_for_url("**/agents/")
    expect(page.get_by_role("heading", name="Agents", exact=True)).to_be_visible()
    assert history_index(page) == home_index + 1, "Chats -> Agents pushes"
    nav.get_by_role("link", name=re.compile("^Activity")).click()
    page.wait_for_url("**/inbox/")
    assert history_index(page) == home_index + 1, "Agents -> Activity replaces"
    page.go_back()
    page.wait_for_url("**/home/")
    expect(nav).to_be_visible()

    nav.get_by_role("link", name=re.compile("^Activity")).click()
    page.wait_for_url("**/inbox/")
    nav.get_by_role("link", name=re.compile("^Chats")).click()
    page.wait_for_url("**/home/")
    assert history_index(page) == home_index, "Chats goes back to its own entry"

    page.goto(web + "/home/search/")
    expect(page.get_by_role("navigation", name="Primary")).to_have_count(0)
    page.context.close()

    desktop = new_page(browser, DESKTOP)
    login(desktop, user, password)
    expect(desktop.get_by_role("navigation", name="Workspace navigation")).to_be_visible()
    expect(desktop.get_by_role("navigation", name="Primary")).to_have_count(0)
    expect(desktop.locator("body")).not_to_have_class(re.compile(r"\bphone-ui\b"))
    desktop.context.close()
    print("Phone shell tabs, back order and system bars verified; desktop unchanged.", flush=True)


def long_press(page, locator):
    box = locator.bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()
    page.wait_for_timeout(700)
    page.mouse.up()


def conversations_and_switcher(browser):
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    token = alice["access_token"]
    server_name = alice["user_id"].split(":", 1)[1]
    space_name = f"Northwind {stamp}"
    release_name = f"release-{stamp}"
    random_name = f"random-{stamp}"
    space_id = api("/createRoom", token, {
        "name": space_name, "preset": "private_chat", "creation_content": {"type": "m.space"},
    })["room_id"]
    release_id = api("/createRoom", token, {"name": release_name, "preset": "private_chat"})["room_id"]
    api(
        f"/rooms/{quote(space_id, safe='')}/state/m.space.child/{quote(release_id, safe='')}",
        token, {"via": [server_name]}, method="PUT",
    )
    random_id = api("/createRoom", token, {
        "name": random_name, "preset": "private_chat", "invite": [bob["user_id"]],
    })["room_id"]
    api("/join/" + quote(random_id, safe=""), bob["access_token"], {})

    page = new_page(browser, PHONE)
    login(page, user, password)
    bar = page.get_by_role("banner")
    switcher = bar.get_by_role("button", name=re.compile(r"switch space", re.I))
    expect(switcher).to_be_visible(timeout=60000)

    def choose(entry):
        switcher.click()
        sheet = page.get_by_role("dialog", name="Your spaces")
        expect(sheet).to_be_visible()
        sheet.get_by_role("button", name=re.compile("^" + re.escape(entry))).click()
        expect(sheet).to_have_count(0)
        expect(bar.get_by_role("button", name=entry + ", switch space", exact=True)).to_be_visible()

    def row(name):
        return page.get_by_role("button", name=re.compile(re.escape(name)))

    choose(space_name)
    expect(row(release_name)).to_be_visible(timeout=30000)
    expect(row(random_name)).to_have_count(0)

    switcher.click()
    sheet = page.get_by_role("dialog", name="Your spaces")
    for entry in (space_name, "Direct messages", "Other rooms", "Join or create a space"):
        expect(sheet.get_by_role("button", name=re.compile("^" + re.escape(entry)))).to_be_visible()
    page.keyboard.press("Escape")
    expect(sheet).to_have_count(0)

    choose("Other rooms")
    expect(row(random_name)).to_be_visible()
    expect(row(release_name)).to_have_count(0)

    page.reload()
    expect(bar.get_by_role("button", name="Other rooms, switch space", exact=True)).to_be_visible(
        timeout=60000)
    expect(row(random_name)).to_be_visible(timeout=30000)

    # An unread message shows on the row and on the Chats tab, and Mark as read clears it.
    api(
        f"/rooms/{quote(random_id, safe='')}/send/m.room.message/{stamp}-unread",
        bob["access_token"], {"msgtype": "m.text", "body": "Deploy is out"}, method="PUT",
    )
    random_row = row(random_name)
    expect(random_row).to_contain_text("Deploy is out", timeout=30000)
    expect(random_row.get_by_label("1 unread")).to_be_visible()
    nav = page.get_by_role("navigation", name="Primary")
    expect(nav.get_by_role("link", name=re.compile(r"^Chats, \d+ unread$"))).to_be_visible()
    long_press(page, random_row)
    actions = page.get_by_role("dialog", name=random_name)
    expect(actions).to_be_visible()
    for action in ("Mark as read", "Mute", "Favorite", "Leave"):
        expect(actions.get_by_role("button", name=action, exact=True)).to_be_visible()
    actions.get_by_role("button", name="Mark as read", exact=True).click()
    expect(actions).to_have_count(0)
    expect(random_row.get_by_label("1 unread")).to_have_count(0, timeout=30000)
    long_press(page, random_row)
    actions.get_by_role("button", name="Mute", exact=True).click()
    expect(actions).to_have_count(0)
    expect(random_row.get_by_label("Muted")).to_be_visible(timeout=30000)
    long_press(page, random_row)
    actions.get_by_role("button", name="Unmute", exact=True).click()
    expect(random_row.get_by_label("Muted")).to_have_count(0, timeout=30000)

    page.get_by_role("button", name="New conversation", exact=True).click()
    new = page.get_by_role("dialog", name="New conversation")
    for action in ("New message", "New room", "Join a room"):
        expect(new.get_by_role("button", name=action, exact=True)).to_be_visible()
    home_index = history_index(page)
    new.get_by_role("button", name="Join a room", exact=True).click()
    expect(new).to_have_count(0)
    join = page.get_by_role("dialog", name="Join a room")
    address = join.get_by_role("textbox", name="Room address or link")
    address.fill("release")
    join.get_by_role("button", name="Join", exact=True).click()
    expect(join.get_by_text("That isn’t a room address", exact=False)).to_be_visible()
    expect(address).to_have_attribute("aria-invalid", "true")
    address.fill(random_id)
    join.get_by_role("button", name="Join", exact=True).click()
    page.wait_for_url(lambda url: "/home/" + random_id in unquote(url))
    expect(page.locator("[contenteditable=true]")).to_be_visible(timeout=30000)
    expect(page.get_by_role("dialog")).to_have_count(0)
    page.go_back()
    page.wait_for_url("**/home/")
    # Back lands on the Conversations entry itself; closed sheets' entries are skipped.
    page.wait_for_function("!(window.history.state && window.history.state.rimpoLayer)")
    assert history_index(page) == home_index, "the join sheets leave no back entries behind"
    expect(bar.get_by_role("button", name="Other rooms, switch space", exact=True)).to_be_visible()

    expect(bar.get_by_role("button", name="Search messages and people", exact=True)).to_be_visible()
    bar.get_by_role("button", name="Profile and settings", exact=True).click()
    page.wait_for_url("**/settings/")
    expect(page.get_by_role("heading", name="Settings", exact=True)).to_be_visible()
    page.go_back()
    page.wait_for_url("**/home/")

    switcher.click()
    page.get_by_role("dialog", name="Your spaces").get_by_role(
        "button", name="Join or create a space", exact=True).click()
    page.wait_for_url("**/spaces/")
    expect(page.get_by_role("heading", name="Spaces", exact=True)).to_be_visible()
    page.go_back()
    page.wait_for_url("**/home/")
    expect(bar.get_by_role("button", name="Other rooms, switch space", exact=True)).to_be_visible()
    page.context.close()
    print("Conversations list, space switcher, room actions and new conversation verified.",
          flush=True)


REGISTER_FLOWS = {"flows": [{"stages": ["m.login.dummy"]}], "session": "sign-in-smoke"}


def offer_registration(page):
    """Answers the registration flows query, so the server looks open to sign-ups."""
    cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "content-type"}

    def answer(route):
        if route.request.method == "OPTIONS":
            route.fulfill(status=204, headers={**cors, "access-control-allow-methods": "POST"})
        else:
            route.fulfill(status=401, headers=cors, json=REGISTER_FLOWS)

    page.context.route("**/_matrix/client/v3/register", answer)


def record_step_slides(page):
    """Keeps the transforms of every animation that starts in the sign-in sheet."""
    page.evaluate("""() => {
      window.__stepSlides = [];
      document.addEventListener('animationstart', (event) => {
        if (!event.target.closest('[data-testid=phone-auth-sheet]')) return;
        event.target.getAnimations().forEach((animation) => {
          window.__stepSlides.push(animation.effect.getKeyframes().map((k) => k.transform || ''));
        });
      }, true);
    }""")


def expect_step_slide(page):
    page.wait_for_function("window.__stepSlides.some((t) => t.some((v) => v.includes('translateX')))")
    page.evaluate("window.__stepSlides = []")


def sign_in_screen(browser):
    custom = {"homeserverList": [], "allowCustomHomeservers": True, "allowRegistration": True}
    page = new_page(browser, PHONE, custom)
    offer_registration(page)
    page.goto(web + "/login/")
    expect(page.locator("body")).to_have_class(re.compile(r"\bphone-ui\b"), timeout=30000)
    server = page.get_by_role("textbox", name="Company server")
    expect(server).to_be_visible(timeout=30000)
    expect(page.get_by_role("button", name="Continue", exact=True)).to_be_visible()
    # Always dark, over main's grid, with no web footer.
    screen = page.get_by_test_id("phone-auth")
    assert css_hex(screen.evaluate("(el) => getComputedStyle(el).backgroundColor")) == "#0e171c"
    grid = page.get_by_test_id("phone-auth-grid")
    expect(grid).to_have_count(1)
    assert grid.evaluate("""(el) => [...el.querySelectorAll('div')].some(
        (d) => getComputedStyle(d).backgroundSize.startsWith('32px 32px'))""")
    expect(page.locator("footer")).to_have_count(0)
    expect(page.get_by_role("link", name="About")).to_have_count(0)
    expect(page.get_by_text("Built on Matrix")).to_have_count(0)
    expect(page.get_by_role("heading", name="Your team's workspace", exact=True)).to_be_visible()
    description = page.get_by_text("Team chat and AI agents on your own server.", exact=True)
    expect(description).to_be_in_viewport()
    one_line = "(el) => el.getBoundingClientRect().height <= parseFloat(getComputedStyle(el).lineHeight) + 1"
    assert description.evaluate(one_line), description.bounding_box()
    # The form is a bottom sheet with a 28 dp top radius, on the bottom edge.
    sheet = page.get_by_test_id("phone-auth-sheet")
    box = sheet.bounding_box()
    assert abs(box["y"] + box["height"] - PHONE["height"]) <= 1, box
    radius = sheet.evaluate("""(el) => { const s = getComputedStyle(el);
        return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomLeftRadius]; }""")
    assert radius == ["28px", "28px", "0px"], radius
    assert css_hex(sheet.evaluate("(el) => getComputedStyle(el).backgroundColor")) == "#121f27"
    for target in (server, page.get_by_role("button", name="Continue", exact=True)):
        assert target.bounding_box()["height"] >= 48, target
    expect(page.locator("input[name=usernameInput]")).to_have_count(0)
    page.wait_for_function("window.__rimpoUiMessages.some((m) => m.type === 'bars')")
    assert last_bars(page) == {"type": "bars", "navColor": "#121f27", "navLightIcons": True}
    shot(page, "task-18-server.png")
    # The keyboard pushes the sheet up: it stays on top of it.
    page.evaluate("document.documentElement.style.setProperty('--rimpo-inset-ime', '300px')")
    server.focus()
    page.wait_for_function("""() => { const r = document.querySelector('[data-testid=phone-auth-sheet]')
        .getBoundingClientRect(); return Math.abs(r.bottom - (innerHeight - 300)) <= 1; }""")
    expect(server).to_be_in_viewport()
    shot(page, "task-18-server-keyboard.png")
    # A server that does not answer gets a themed, plain-language error.
    server.fill("127.0.0.1:9")
    page.get_by_role("button", name="Continue", exact=True).click()
    error = page.get_by_role("alert")
    expect(error).to_have_text(re.compile(
        r"^(The server didn't respond\. Try again\.|We couldn't find a Matrix server at that "
        r"address\.)$"), timeout=30000)
    assert css_hex(error.evaluate("(el) => getComputedStyle(el).color")) == "#f2a4a4"
    shot(page, "task-18-error.png")
    page.evaluate("document.documentElement.style.removeProperty('--rimpo-inset-ime')")
    # Server, then the choose step, then the form: each step slides in horizontally.
    record_step_slides(page)
    server.fill(hs)
    page.get_by_role("button", name="Continue", exact=True).click()
    sign_in = page.get_by_role("button", name="Sign in", exact=True)
    expect(sign_in).to_be_visible(timeout=30000)
    expect_step_slide(page)
    create = page.get_by_role("button", name="Create account", exact=True)
    expect(create).to_be_visible()
    for target in (sign_in, create):
        assert target.bounding_box()["height"] >= 48, target
    shot(page, "task-18-choose.png")
    sign_in.click()
    expect(page.locator("input[name=usernameInput]")).to_be_visible(timeout=30000)
    expect_step_slide(page)
    expect(page.locator("input[name=passwordInput]")).to_be_visible()
    login_button = page.get_by_role("button", name="Login", exact=True)
    expect(login_button).to_be_visible()
    assert login_button.bounding_box()["height"] >= 48
    change = page.get_by_role("button", name=re.compile(r"^Change server"))
    assert change.bounding_box()["height"] >= 48
    expect(page.get_by_role("link", name="Twitter")).to_have_count(0)
    expect(page.get_by_role("link", name="Forgot password?", exact=True)).to_be_visible()
    shot(page, "task-18-sign-in.png")
    # A wrong password is announced in plain words.
    page.locator("input[name=usernameInput]").fill(users[1][0])
    page.locator("input[name=passwordInput]").fill("not-the-password-" + stamp)
    login_button.click()
    expect(page.get_by_role("alert").filter(has_text="Wrong username or password.")).to_be_visible(
        timeout=30000)
    # Back walks the steps in reverse: sign-in, then the choices, then the server.
    page.go_back()
    expect(sign_in).to_be_visible(timeout=30000)
    expect(page.locator("input[name=usernameInput]")).to_have_count(0)
    page.go_back()
    expect(page.get_by_role("textbox", name="Company server")).to_be_visible(timeout=30000)
    expect(sign_in).to_have_count(0)
    page.get_by_role("textbox", name="Company server").fill(hs)
    page.get_by_role("button", name="Continue", exact=True).click()
    sign_in.click(timeout=30000)
    expect(page.locator("input[name=usernameInput]")).to_be_visible(timeout=30000)
    # Change goes back to the server step with the current server filled in.
    change.click()
    expect(page.get_by_role("textbox", name="Company server")).to_have_value(hs, timeout=30000)
    expect(page.locator("input[name=usernameInput]")).to_have_count(0)
    expect(page.get_by_role("button", name="Login", exact=True)).to_have_count(0)
    page.get_by_role("button", name="Continue", exact=True).click()
    create.click(timeout=30000)
    expect(page.locator("input[name=confirmPasswordInput]")).to_be_visible(timeout=30000)
    expect(page.locator("form").get_by_role("button", name="Create account", exact=True)
           ).to_be_visible()
    expect(page.get_by_text("Confirm password", exact=True)).to_be_visible()
    # A taller form never covers the hero text: what doesn't fit is clipped away instead.
    assert description.evaluate("""(el) => {
        const text = el.getBoundingClientRect();
        const sheet = document.querySelector('[data-testid=phone-auth-sheet]').getBoundingClientRect();
        return text.left >= innerWidth || text.bottom <= sheet.top; }""")
    expect(page.get_by_role("heading", name="Your team's workspace")).to_be_in_viewport()
    shot(page, "task-18-register.png")
    page.context.close()

    # The dark app theme gets the same dark screen.
    dark = new_page(browser, PHONE, custom, color_scheme="dark")
    dark.goto(web + "/login/")
    expect(dark.get_by_role("textbox", name="Company server")).to_be_visible(timeout=30000)
    for test_id, expected in (("phone-auth", "#0e171c"), ("phone-auth-sheet", "#121f27")):
        actual = dark.get_by_test_id(test_id).evaluate(
            "(el) => getComputedStyle(el).backgroundColor")
        assert css_hex(actual) == expected, (test_id, actual)
    expect(dark.get_by_test_id("phone-auth-grid")).to_have_count(1)
    dark.context.close()

    # A server fixed by the configuration is never a field: the phone starts on the choose step.
    locked = new_page(browser, PHONE)
    locked.goto(web + "/login/")
    expect(locked.get_by_text(re.sub(r"^https?://", "", hs), exact=True).first).to_be_visible(
        timeout=30000)
    expect(locked.get_by_role("textbox", name="Company server")).to_have_count(0)
    expect(locked.get_by_role("button", name="Continue", exact=True)).to_have_count(0)
    expect(locked.get_by_role("button", name="Create account", exact=True)).to_have_count(0)
    locked.get_by_role("button", name="Sign in", exact=True).click()
    expect(locked.get_by_role("button", name="Login", exact=True)).to_be_visible(timeout=30000)
    locked.context.close()

    # The device language picks the copy.
    pt = new_page(browser, PHONE, custom, locale="pt-BR")
    pt.goto(web + "/login/")
    auth = PT_BR["Phone"]["auth"]
    expect(pt.get_by_role("heading", name=auth["headline"], exact=True)).to_be_visible(
        timeout=30000)
    pt_description = pt.get_by_text(auth["description"], exact=True)
    assert pt_description.evaluate(one_line), pt_description.bounding_box()
    pt_server = pt.get_by_role("textbox", name=auth["server_label"])
    expect(pt_server).to_be_visible()
    pt_server.fill(hs)
    pt.get_by_role("button", name=PT_BR["Auth"]["continue"], exact=True).click()
    pt.get_by_role("button", name=PT_BR["Auth"]["choose"]["login"], exact=True).click(
        timeout=30000)
    form = auth["form"]
    expect(pt.get_by_text(form["username"], exact=True)).to_be_visible(timeout=30000)
    expect(pt.get_by_text(form["password"], exact=True)).to_be_visible()
    expect(pt.get_by_role("link", name=form["forgot_password"], exact=True)).to_be_visible()
    expect(pt.locator("form").get_by_role("button", name=form["login"], exact=True)).to_be_visible()
    shot(pt, "task-18-sign-in-pt-br.png")
    pt.context.close()
    print("Phone sign-in: dark sheet over the grid, keyboard, error, steps, register and pt-BR",
          flush=True)


def set_up_secure_messaging(page, password):
    """Turns on cross-signing and secret storage from the desktop settings; returns the key."""
    page.get_by_role("button", name="User Settings", exact=True).click()
    page.get_by_role("button", name="Devices", exact=True).click()
    enable = page.get_by_role("button", name="Enable", exact=True)
    reset = page.get_by_role("button", name="Device verification options", exact=True)
    expect(enable.or_(reset)).to_be_visible(timeout=30000)
    if enable.count():
        enable.click()
    else:
        # Left over from an earlier run: reset it, so this run knows the recovery key.
        reset.click()
        page.get_by_role("button", name="Reset", exact=True).click()  # the menu item
        expect(page.get_by_text("Resetting device verification is permanent.")).to_be_visible()
        page.get_by_role("button", name="Reset", exact=True).click()
    page.get_by_role("button", name="Continue", exact=True).click()
    # Synapse asks for the password only when keys are replaced, not on the first upload.
    show = page.get_by_role("button", name="Show", exact=True)
    password_field = page.locator("input[name=passwordInput]")
    expect(show.or_(password_field)).to_be_visible(timeout=60000)
    if password_field.count():
        password_field.fill(password)
        page.get_by_role("button", name="Continue", exact=True).last.click()
    show.click(timeout=60000)
    key = page.get_by_text(re.compile(r"^(\w{4} ){11}\w{4}$")).inner_text()
    page.goto(web + "/home/")
    return key


def verify_prompt(browser):
    (other, other_password), (user, password) = users
    alice = api_login(other, other_password)
    bob = api_login(user, password)
    # An encrypted room with a message that no new session of bob can decrypt. One room per
    # account, found by its alias on later runs (Synapse rate-limits room creation).
    vault_name = "Encrypted vault"
    vault_alias = "#phone-smoke-vault:" + alice["user_id"].split(":", 1)[1]
    try:
        vault_id = api("/directory/room/" + quote(vault_alias, safe=""))["room_id"]
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        vault_id = api("/createRoom", alice["access_token"], {
            "name": vault_name, "preset": "private_chat", "invite": [bob["user_id"]],
            "room_alias_name": "phone-smoke-vault",
            "initial_state": [{"type": "m.room.encryption", "state_key": "",
                               "content": {"algorithm": "m.megolm.v1.aes-sha2"}}],
        })["room_id"]
    api("/join/" + quote(vault_id, safe=""), bob["access_token"], {})
    api(f"/rooms/{quote(vault_id, safe='')}/send/m.room.encrypted/{stamp}-sealed",
        alice["access_token"], {
            "algorithm": "m.megolm.v1.aes-sha2", "sender_key": "A" * 43,
            "session_id": "B" * 43, "device_id": alice["device_id"],
            "ciphertext": "AwgAEhAAAAAAAAAAAAAAAAAAAAAA",
        }, method="PUT")

    # A first session sets up secure messaging, as a desktop user would.
    first = new_page(browser, DESKTOP)
    login(first, user, password)
    recovery_key = set_up_secure_messaging(first, password)

    # A new desktop session is unverified too, yet desktop never redirects to the phone screen.
    desktop = new_page(browser, DESKTOP)
    login(desktop, user, password)
    desktop.get_by_role("button", name="User Settings", exact=True).click()
    desktop.get_by_role("button", name="Devices", exact=True).click()
    expect(desktop.get_by_text("Unverified", exact=True).first).to_be_visible(timeout=30000)
    desktop.wait_for_timeout(2000)
    assert desktop.url.endswith("/home/"), desktop.url
    expect(desktop.get_by_role("heading", name="Protect this device")).to_have_count(0)
    desktop.context.close()

    page = new_page(browser, PHONE)
    login(page, user, password)
    page.wait_for_url("**/verify/", timeout=60000)
    expect(page.get_by_role("heading", name="Protect this device", exact=True)).to_be_visible()
    for action in ("Confirm on another device", "Use recovery key", "Skip for now"):
        expect(page.get_by_role("button", name=action, exact=True)).to_be_visible()
    shot(page, "task-10-verify.png")
    page.get_by_role("button", name="Skip for now", exact=True).click()
    sheet = page.get_by_role("dialog", name="Skip verification?")
    expect(sheet.get_by_text("encrypted messages won’t be readable", exact=False)).to_be_visible()
    sheet.get_by_role("button", name="Skip", exact=True).click()
    page.wait_for_url("**/home/")
    banner = page.get_by_role("button", name="Verify this device to read encrypted messages")
    expect(banner).to_be_visible(timeout=30000)
    page.get_by_role("banner").get_by_role("button", name=re.compile("switch space")).click()
    switcher = page.get_by_role("dialog", name="Your spaces")
    switcher.get_by_role("button", name=re.compile("^Other rooms")).click()
    expect(switcher).to_have_count(0)
    vault_row = page.get_by_role("button", name=re.compile(re.escape(vault_name)))
    expect(vault_row).to_contain_text("Encrypted message", timeout=30000)
    expect(page.locator("body")).not_to_contain_text("DecryptionError")
    expect(page.locator("body")).not_to_contain_text("Unable to decrypt")
    shot(page, "task-10-banner.png")
    # The prompt comes once per session: after a reload the list stays.
    page.reload()
    expect(banner).to_be_visible(timeout=60000)
    page.wait_for_timeout(2000)
    assert page.url.endswith("/home/"), page.url

    # The banner opens the screen again; the first session confirms the emoji.
    banner.click()
    page.wait_for_url("**/verify/")
    page.get_by_role("button", name="Confirm on another device", exact=True).click()
    expect(page.get_by_text("Accept the request", exact=False)).to_be_visible()
    # The first session shows Cinny's incoming request dialog.
    expect(first.get_by_text("Click accept to start the verification process.")).to_be_visible(
        timeout=30000)
    first.get_by_role("button", name="Accept", exact=True).click()
    emoji = page.get_by_role("list", name="Emoji to compare")
    expect(emoji.get_by_role("listitem")).to_have_count(7, timeout=30000)
    shot(page, "task-10-emoji.png")
    first.get_by_role("button", name="They Match", exact=True).click()
    page.get_by_role("button", name="They match", exact=True).click()
    page.wait_for_url("**/home/", timeout=30000)
    expect(banner).to_have_count(0, timeout=30000)
    page.context.close()
    first.context.close()

    # Another new session uses the recovery key instead.
    phone = new_page(browser, PHONE)
    login(phone, user, password)
    phone.wait_for_url("**/verify/", timeout=60000)
    phone.get_by_role("button", name="Use recovery key", exact=True).click()
    field = phone.get_by_role("textbox", name="Recovery key")
    field.fill("EsTc aaaa bbbb cccc")
    phone.get_by_role("button", name="Continue", exact=True).click()
    expect(phone.get_by_text("doesn’t match", exact=False)).to_be_visible(timeout=30000)
    field.fill(recovery_key)
    phone.get_by_role("button", name="Continue", exact=True).click()
    phone.wait_for_url("**/home/", timeout=60000)
    expect(phone.get_by_role(
        "button", name="Verify this device to read encrypted messages")).to_have_count(0, timeout=30000)
    phone.context.close()

    # Without secure messaging there is no prompt, and the screen offers to set it up.
    plain = new_page(browser, PHONE)
    login(plain, other, other_password)
    plain.goto(web + "/verify/")
    expect(plain.get_by_role("button", name="Set up secure messaging", exact=True)).to_be_visible(
        timeout=60000)
    plain.context.close()
    print("Verification prompt, skip, banner, previews, emoji and recovery key verified.", flush=True)


def room_flow(browser):
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    # One "release" room per account, found by its alias on later runs (createRoom is rate-limited).
    alias = "#phone-smoke-release:" + alice["user_id"].split(":", 1)[1]
    try:
        room_id = api("/directory/room/" + quote(alias, safe=""))["room_id"]
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        room_id = api("/createRoom", alice["access_token"], {
            "name": "release", "preset": "private_chat", "invite": [bob["user_id"]],
            "room_alias_name": "phone-smoke-release",
        })["room_id"]
    api("/join/" + quote(room_id, safe=""), bob["access_token"], {})

    page = new_page(browser, PHONE)
    login(page, user, password)
    bar = page.get_by_role("banner")
    bar.get_by_role("button", name=re.compile(r"switch space", re.I)).click(timeout=60000)
    spaces = page.get_by_role("dialog", name="Your spaces")
    spaces.get_by_role("button", name=re.compile("^Other rooms")).click()
    expect(spaces).to_have_count(0)
    release_row = page.get_by_role("button", name=re.compile(r"^release(?![-\w])"))
    expect(release_row).to_be_visible(timeout=30000)
    home_index = history_index(page)

    def open_room():
        release_row.click()
        expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible(timeout=30000)

    open_room()
    room_url = page.url
    expect(bar).to_contain_text("members")
    expect(page.get_by_role("navigation", name="Primary")).to_have_count(0)

    composer = page.locator("[data-phone-composer]")
    field = composer.locator("[contenteditable=true]")
    send = composer.get_by_role("button", name="Send", exact=True)
    expect(field).to_be_visible(timeout=30000)
    expect(composer).to_contain_text("Message #release")
    expect(send).to_have_count(0)
    # In a room the system navigation bar takes the composer's color.
    composer_color = css_hex(composer.evaluate("(el) => getComputedStyle(el).backgroundColor"))
    page.wait_for_function(
        "(color) => [...window.__rimpoUiMessages].reverse()"
        ".find((m) => m.type === 'bars')?.navColor === color", arg=composer_color)

    field.click()
    page.keyboard.type("hello phone")
    expect(send).to_be_visible()
    send.click()
    expect(send).to_have_count(0)
    messages = page.locator("[data-message-id]")
    expect(messages.last).to_contain_text("hello phone", timeout=30000)
    shot(page, "task-11-room.png")

    sheet = page.get_by_role("dialog", name="Message actions")

    def press_hello():
        text = messages.filter(has_text="hello phone").last.get_by_text("hello phone", exact=True)
        # A room that just opened is still scrolling to the bottom: press once the row settles.
        text.scroll_into_view_if_needed()
        previous = None
        for _ in range(40):
            current = text.bounding_box()
            if current == previous:
                break
            previous = current
            page.wait_for_timeout(100)
        long_press(page, text)
        expect(sheet).to_be_visible()

    # Emoji and Attach are 48 dp touch targets.
    for name in ("Emoji", "Attach"):
        box = composer.get_by_role("button", name=name, exact=True).bounding_box()
        assert box["width"] >= 48 and box["height"] >= 48, (name, box)

    # System back closes the emoji board first and stays in the room.
    composer.get_by_role("button", name="Emoji", exact=True).click()
    emoji_search = page.get_by_placeholder("Search", exact=True)
    expect(emoji_search).to_be_visible()
    page.go_back()
    expect(emoji_search).to_have_count(0)
    assert page.url == room_url, page.url
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible()

    # A press that starts on the local echo survives the server confirming the message. The
    # send is held so the row still shows the local echo when the finger goes down; then the
    # send goes through and Bob posts, so the timeline re-renders with the server ID while the
    # finger is still down. The row must be the same element afterwards, and the sheet opens.
    held = []
    send_route = "**/rooms/*/send/m.room.message/*"
    page.route(send_route, lambda route: held.append(route))
    early = f"early press {stamp}"
    field.click()
    page.keyboard.type(early)
    send.click()
    echo = messages.filter(has_text=early)
    expect(echo).to_have_count(1, timeout=30000)
    for _ in range(100):
        if held:
            break
        page.wait_for_timeout(50)
    assert held, "the send request was not held"
    assert echo.get_attribute("data-message-id").startswith("~")
    echo.evaluate("(el) => { el.dataset.pressProbe = 'yes'; }")
    # A finger, not a mouse: the new message moves the row under it, which would make a mouse
    # leave the row. Touch pointers stay with the element they went down on.
    box = echo.get_by_text(early, exact=True).bounding_box()
    finger = [{"x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2}]
    cdp = page.context.new_cdp_session(page)
    cdp.send("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 1})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": finger})
    pressed_at = time.monotonic()
    with page.expect_request_finished(lambda request: "/send/m.room.message/" in request.url):
        held.pop().continue_()
    page.unroute(send_route)
    api(f"/rooms/{quote(room_id, safe='')}/send/m.room.message/{stamp}-echo",
        bob["access_token"], {"msgtype": "m.text", "body": f"echo check {stamp}"}, method="PUT")
    page.wait_for_function(
        "(text) => [...document.querySelectorAll('[data-message-id]')].some("
        "(el) => el.textContent.includes(text) && el.dataset.messageId.startsWith('$'))",
        arg=early, timeout=10000)
    echoed_in = time.monotonic() - pressed_at
    page.wait_for_timeout(max(0, int((0.7 - echoed_in) * 1000)))
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    cdp.send("Emulation.setTouchEmulationEnabled", {"enabled": False})
    cdp.detach()
    assert echo.get_attribute("data-message-id").startswith("$")
    assert echo.get_attribute("data-press-probe") == "yes", "the row was re-created by the echo"
    expect(sheet).to_be_visible()
    print(f"Server echo reached the pressed row {echoed_in:.2f}s into the press.", flush=True)
    page.go_back()
    expect(sheet).to_have_count(0)

    # Long-press opens the actions sheet; back closes it and stays in the room.
    press_hello()
    for action in ("Reply", "Copy", "Edit", "Delete"):
        expect(sheet.get_by_role("button", name=action, exact=True)).to_be_visible()
    expect(sheet.get_by_role("group", name="Quick reactions")).to_be_visible()
    shot(page, "task-11-message-sheet.png")
    page.go_back()
    expect(sheet).to_have_count(0)
    assert page.url == room_url, page.url
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible()

    # Reply from the sheet puts the message above the composer.
    press_hello()
    sheet.get_by_role("button", name="Reply", exact=True).click()
    expect(sheet).to_have_count(0)
    cancel_reply = composer.get_by_role("button", name="Cancel reply", exact=True)
    expect(cancel_reply).to_be_visible()
    expect(composer).to_contain_text("hello phone")
    cancel_reply.click()
    expect(cancel_reply).to_have_count(0)

    # Attach opens the attach sheet; back closes it.
    composer.get_by_role("button", name="Attach", exact=True).click()
    attach = page.get_by_role("dialog", name="Attach")
    for action in ("Photo & video", "Camera", "File"):
        expect(attach.get_by_role("button", name=action, exact=True)).to_be_visible()
    shot(page, "task-11-attach.png")
    page.go_back()
    expect(attach).to_have_count(0)
    assert page.url == room_url, page.url

    # Overflow -> Room info is a pushed screen; back returns to the room.
    bar.get_by_role("button", name="More options", exact=True).click()
    more = page.get_by_role("dialog", name="release")
    for action in ("Search in room", "Pinned messages", "Notifications", "Room info"):
        expect(more.get_by_role("button", name=action, exact=True)).to_be_visible()
    more.get_by_role("button", name="Room info", exact=True).click()
    page.wait_for_url("**/info/")
    expect(page.get_by_role("heading", name="Room info", exact=True)).to_be_visible()
    for group in ("Members", "Files", "Notifications", "Encryption"):
        expect(page.get_by_role("heading", name=group, exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Leave room", exact=True)).to_be_visible()
    shot(page, "task-11-room-info.png")
    page.go_back()
    page.wait_for_url(room_url)
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible()

    page.go_back()
    page.wait_for_url("**/home/")
    page.wait_for_function("!(window.history.state && window.history.state.rimpoLayer)")
    assert history_index(page) == home_index, "the room's sheets leave no back entries behind"

    # Pin a message from its sheet, open it from Pinned messages: it opens on the room screen,
    # and one back still leaves the room.
    api(f"/rooms/{quote(room_id, safe='')}/state/m.room.pinned_events", alice["access_token"],
        {"pinned": []}, method="PUT")
    open_room()
    press_hello()
    sheet.get_by_role("button", name="Pin", exact=True).click()
    expect(sheet).to_have_count(0)
    bar.get_by_role("button", name="More options", exact=True).click()
    page.get_by_role("dialog", name="release").get_by_role(
        "button", name="Pinned messages", exact=True).click()
    pinned = page.get_by_role("dialog", name="Pinned messages")
    expect(pinned.get_by_text("hello phone")).to_be_visible(timeout=30000)
    expect(pinned.get_by_text("Pinned Messages", exact=True)).to_have_count(0)
    shot(page, "task-11-pinned.png")
    pinned.get_by_text("Open", exact=True).click()
    expect(pinned).to_have_count(0)
    page.wait_for_url(re.compile(re.escape(room_url.rstrip("/")) + r"/(\$|%24)[^/]+/?$"))
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible()
    page.go_back()
    page.wait_for_url("**/home/")
    page.wait_for_function("!(window.history.state && window.history.state.rimpoLayer)")
    assert history_index(page) == home_index, "back from a pinned message leaves the room"

    # Keyboard (Review Focus 5): with the IME open, the composer sits right above it and a new
    # message keeps the timeline pinned to the bottom.
    open_room()
    field.click()
    page.evaluate("document.documentElement.style.setProperty('--rimpo-inset-ime', '300px')")
    keyboard_top = PHONE["height"] - 300
    page.wait_for_function(
        "(top) => Math.abs(document.querySelector('[data-phone-composer]')"
        ".getBoundingClientRect().bottom - top) <= 1", arg=keyboard_top)
    incoming = f"keyboard check {stamp}"
    api(f"/rooms/{quote(room_id, safe='')}/send/m.room.message/{stamp}-ime",
        bob["access_token"], {"msgtype": "m.text", "body": incoming}, method="PUT")
    message = page.get_by_text(incoming, exact=True)
    expect(message).to_be_visible(timeout=30000)
    composer_box = composer.bounding_box()
    assert abs(composer_box["y"] + composer_box["height"] - keyboard_top) <= 1, composer_box
    # The timeline scrolls smoothly to the new message, which ends up right above the composer.
    for _ in range(30):
        box = message.bounding_box()
        if box["y"] >= 0 and box["y"] + box["height"] <= composer_box["y"] + 1:
            break
        page.wait_for_timeout(100)
    else:
        raise AssertionError(("new message hidden behind the composer", box, composer_box))
    page.evaluate("document.documentElement.style.removeProperty('--rimpo-inset-ime')")

    # The app bar's back arrow behaves like system back.
    bar.get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url("**/home/")
    assert history_index(page) == home_index, "the back arrow pops the room entry"
    page.context.close()
    print("Room screen, message sheet, composer, attach sheet, room info and keyboard verified.",
          flush=True)

CORAL = "#e9765a"
PT_BR = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public",
                                    "locales", "pt-BR.json"), encoding="utf-8"))


def mark_all_read(token):
    """Sends a read receipt for the latest event of every joined room (clears old mentions)."""
    for room_id in api("/joined_rooms", token)["joined_rooms"]:
        room = quote(room_id, safe="")
        chunk = api(f"/rooms/{room}/messages?dir=b&limit=1", token).get("chunk", [])
        if chunk:
            api(f"/rooms/{room}/receipt/m.read/{quote(chunk[0]['event_id'], safe='')}", token, {},
                method="POST")


def reject_invites(token):
    """Leaves every pending invite, so nothing but a mention can light the Activity dot."""
    sync_filter = json.dumps({
        "room": {"timeline": {"limit": 1}, "state": {"lazy_load_members": True},
                 "ephemeral": {"not_types": ["*"]}, "account_data": {"not_types": ["*"]}},
        "presence": {"not_types": ["*"]}, "account_data": {"not_types": ["*"]},
    })
    invites = api("/sync?timeout=0&filter=" + quote(sync_filter), token).get(
        "rooms", {}).get("invite", {})
    for room_id in invites:
        api(f"/rooms/{quote(room_id, safe='')}/leave", token, {}, method="POST")


def visual_v2(browser):
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    token = alice["access_token"]
    # One room per account, found by its alias on later runs (createRoom is rate-limited).
    alias = "#phone-smoke-visual:" + alice["user_id"].split(":", 1)[1]
    try:
        room_id = api("/directory/room/" + quote(alias, safe=""))["room_id"]
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        room_id = api("/createRoom", token, {
            "name": "visual", "preset": "private_chat", "invite": [bob["user_id"]],
            "room_alias_name": "phone-smoke-visual",
        })["room_id"]
    api("/join/" + quote(room_id, safe=""), bob["access_token"], {})
    mark_all_read(token)
    reject_invites(token)
    api(f"/rooms/{quote(room_id, safe='')}/send/m.room.message/{stamp}-plain",
        bob["access_token"], {"msgtype": "m.text", "body": "Release notes are up"}, method="PUT")

    page = new_page(browser, PHONE)
    login(page, user, password)
    bar = page.get_by_role("banner")
    nav = page.get_by_role("navigation", name="Primary")
    fab = page.get_by_role("button", name="New conversation", exact=True)
    title = bar.get_by_role("heading", name="Chats", exact=True)
    expect(title).to_be_visible(timeout=60000)
    bar.get_by_role("button", name=re.compile(r"switch space")).click()
    switcher = page.get_by_role("dialog", name="Your spaces")
    switcher.get_by_role("button", name=re.compile("^Other rooms")).click()
    expect(switcher).to_have_count(0)
    visual_row = page.get_by_role("button", name=re.compile(r"^visual(?![-\w])"))
    expect(visual_row).to_contain_text("Release notes are up", timeout=30000)
    chips = page.get_by_role("group", name="Filter conversations")
    unread_chip = chips.get_by_role("button").filter(has_text="Unread")

    def bg(locator):
        return css_hex(locator.evaluate("(el) => getComputedStyle(el).backgroundColor"))

    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        page.wait_for_timeout(300)
        # The bottom bar is a floating pill, with the FAB beside it as its own button.
        nav_box = nav.bounding_box()
        radius = float(nav.evaluate("(el) => parseFloat(getComputedStyle(el).borderTopLeftRadius)"))
        assert radius >= 28, (scheme, radius)
        assert nav_box["width"] < PHONE["width"] - 32, (scheme, nav_box)
        fab_box = fab.bounding_box()
        assert fab.evaluate("(el, nav) => !nav.contains(el)", nav.element_handle())
        assert fab_box["x"] >= nav_box["x"] + nav_box["width"], (scheme, fab_box, nav_box)
        assert abs((fab_box["y"] + fab_box["height"] / 2)
                   - (nav_box["y"] + nav_box["height"] / 2)) <= 2, (fab_box, nav_box)
        # Large title, and the petrol gradient under the status bar in dark only.
        assert title.evaluate("(el) => getComputedStyle(el).fontSize") == "26px"
        header_image = bar.evaluate("(el) => getComputedStyle(el).backgroundImage")
        assert ("gradient" in header_image) == (scheme == "dark"), (scheme, header_image)
        # The selected chip stands out from the others.
        selected_bg = bg(chips.locator("[aria-pressed=true]"))
        others = chips.locator("[aria-pressed=false]")
        for index in range(others.count()):
            assert bg(others.nth(index)) != selected_bg, (scheme, index, selected_bg)
        # Plain unread counts are mint (the theme's primary), never coral.
        row_badge = visual_row.get_by_label("1 unread")
        expect(row_badge).to_be_visible()
        assert bg(row_badge) != CORAL, scheme
        chip_badge = unread_chip.locator("[data-count]")
        expect(chip_badge).to_be_visible()
        assert bg(chip_badge) != CORAL, scheme
        expect(nav.locator("[data-activity-dot]")).to_have_count(0)
        shot(page, f"task-17-chats-{scheme}.png")

    # A mention turns the row's badge, the Unread chip's count and the Activity dot coral.
    display = api(f"/profile/{quote(alice['user_id'], safe='')}/displayname", token).get(
        "displayname") or user
    api(f"/rooms/{quote(room_id, safe='')}/send/m.room.message/{stamp}-mention",
        bob["access_token"], {
            "msgtype": "m.text", "body": f"{display}: can you check the release?",
            "m.mentions": {"user_ids": [alice["user_id"]]},
        }, method="PUT")
    expect(visual_row).to_contain_text("can you check the release", timeout=30000)
    mention_badge = visual_row.get_by_label(re.compile(r"mention", re.I))
    expect(mention_badge).to_be_visible(timeout=30000)
    assert bg(mention_badge) == CORAL
    assert bg(unread_chip.locator("[data-count]")) == CORAL
    expect(nav.locator("[data-activity-dot]")).to_be_visible()
    mark_all_read(token)
    expect(mention_badge).to_have_count(0, timeout=30000)

    # Space switcher sheet, dark and light.
    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        bar.get_by_role("button", name=re.compile(r"switch space")).click()
        expect(switcher).to_be_visible()
        shot(page, f"task-17-switcher-{scheme}.png")
        page.keyboard.press("Escape")
        expect(switcher).to_have_count(0)

    # Room screen, dark and light.
    visual_row.click()
    expect(bar.get_by_role("heading", name="visual", exact=True)).to_be_visible(timeout=30000)
    expect(nav).to_have_count(0)
    expect(fab).to_have_count(0)
    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        shot(page, f"task-17-room-{scheme}.png")
    page.go_back()
    page.wait_for_url("**/home/")

    # Protect this device (this account has no secure messaging, so it offers to set it up).
    page.goto(web + "/verify/")
    expect(page.get_by_role("heading", name="Protect this device", exact=True)).to_be_visible(
        timeout=60000)
    expect(nav).to_have_count(0)
    page.wait_for_timeout(2000)  # the reload's "Connecting…" bar clears
    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        shot(page, f"task-17-verify-{scheme}.png")
    page.go_back()
    page.wait_for_url("**/home/")

    # The search pill opens Search.
    page.emulate_media(color_scheme="light")
    bar.get_by_role("button", name="Search messages and people", exact=True).click()
    page.wait_for_url("**/search/")
    page.context.close()

    # The device language picks the copy: pt-BR tab labels come from pt-BR.json.
    context = browser.new_context(viewport=PHONE, color_scheme="light", locale="pt-BR")

    def configure(route):
        original = route.fetch()
        route.fulfill(response=original, json={
            **original.json(), "homeserverList": [hs],
            "allowCustomHomeservers": False, "allowRegistration": False,
        })

    context.route(web + "/config.json", configure)
    context.add_init_script(FAKE_ANDROID_BRIDGE)
    context.add_init_script(HIDE_DEV_TOOLS)
    pt = context.new_page()
    login(pt, user, password)
    pt_nav = pt.get_by_role("navigation", name=PT_BR["Phone"]["nav"]["label"])
    tabs = PT_BR["Phone"]["tabs"]
    for key in ("chats", "agents", "activity"):
        expect(pt_nav.get_by_text(tabs[key], exact=True)).to_be_visible(timeout=60000)
    expect(pt.get_by_role("banner").get_by_role("heading", name=tabs["chats"], exact=True)
           ).to_be_visible()
    context.close()
    print("Visual v2: pill nav and FAB, large title, chips, badge colors, search and pt-BR "
          "verified.", flush=True)


SCENARIOS = [
    shell_tabs, conversations_and_switcher, sign_in_screen, verify_prompt, room_flow,
    visual_v2,
]

with sync_playwright() as p:
    browser = p.chromium.launch(channel=os.environ.get("MATRIX_TEST_BROWSER_CHANNEL"))
    try:
        only = os.environ.get("PHONE_SMOKE_ONLY")  # a scenario name, to run just that one
        for scenario in SCENARIOS:
            if only and scenario.__name__ != only:
                continue
            scenario(browser)
    finally:
        browser.close()
