"""Exercise the phone UI at 390 x 844 against a disposable Matrix homeserver.

Scenarios run in order, each in fresh browser contexts. Run after tests/matrix_smoke.py with the
same environment (see HACKING.md).
"""

import json
import os
import re
import struct
import time
import urllib.error
import urllib.request
import uuid
import zlib
from datetime import datetime, timedelta, timezone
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


# Matches outside the inert copy of the screen a push or back is leaving.
NOT_GHOST = ":not([data-phone-screen-ghost], [data-phone-screen-ghost] *)"


def skip_screen_copies(page):
    """Makes the page's CSS and text lookups ignore the copy of the screen being left, which
    repeats that screen's text for 250 ms. Role lookups already skip it (it is aria-hidden)."""
    locate = page.locator
    for name in ("locator", "get_by_text", "get_by_label", "get_by_placeholder",
                 "get_by_title", "get_by_alt_text"):
        def scoped(*args, _lookup=getattr(page, name), **kwargs):
            return _lookup(*args, **kwargs).and_(locate(NOT_GHOST))
        setattr(page, name, scoped)
    return page


def new_page(browser, viewport, client_config=None, color_scheme="light", locale="en-US",
             reduced_motion="no-preference", touch=False, service_workers="allow"):
    """A page in a fresh context.

    English labels by default: the client follows the device language (pt-BR included).
    Motion is on, as on a phone. During a push the leaving screen stays on screen for 250 ms as
    an inert, aria-hidden copy (`[data-phone-screen-ghost]`). Role lookups skip it by
    themselves; `skip_screen_copies` makes the page's other lookups skip it too.
    `touch` emulates a phone's touch screen, where the primary pointer cannot hover.
    `service_workers="block"` stands in for the Android WebView, where none runs.
    """
    context = browser.new_context(viewport=viewport, color_scheme=color_scheme, locale=locale,
                                  reduced_motion=reduced_motion, has_touch=touch,
                                  is_mobile=touch, service_workers=service_workers)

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
    page = skip_screen_copies(context.new_page())
    page.on("pageerror", lambda error: print("page error:", error, flush=True))
    return page


def api(path, token=None, payload=None, method=None, version="v3"):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(
        hs + "/_matrix/client/" + version + path,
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


def login(page, user, password, locale="en-US"):
    """Signs in through the choose step and the form, with the button names of `locale`."""
    page.goto(web + "/login/")
    username = page.locator("input[name=usernameInput]")
    if locale == "pt-BR":
        choose_name, submit_name = (PT_BR["Auth"]["choose"]["login"],
                                    PT_BR["Phone"]["auth"]["form"]["login"])
    else:
        choose_name, submit_name = "Sign in", "Sign in"
    sign_in = page.get_by_role("button", name=choose_name, exact=True)
    # The server's sign-in choices come first, then the form.
    expect(username.or_(sign_in)).to_be_visible(timeout=30000)
    if sign_in.count():
        sign_in.click()
    username.fill(user, timeout=30000)
    page.locator("input[name=passwordInput]").fill(password)
    page.get_by_role("button", name=submit_name, exact=True).click()
    page.wait_for_url("**/home/", timeout=60000)


def open_past_device_prompt(page, url, landmark):
    """Opens `url` right after a sign-in and waits for `landmark`. An account that already uses
    encryption is first asked to protect the new device, before or after the page shows."""
    skip = page.get_by_role("button", name="Skip for now", exact=True)
    page.goto(url)
    page.wait_for_timeout(3000)
    expect(skip.or_(landmark).first).to_be_visible(timeout=60000)
    if skip.count():
        skip.click()
        page.get_by_role("dialog", name="Skip verification?").get_by_role(
            "button", name="Skip", exact=True).click()
        page.wait_for_url(lambda current: "/verify/" not in current)
        page.goto(url)
    expect(landmark).to_be_visible(timeout=60000)


def history_index(page):
    return page.evaluate("window.history.state && window.history.state.idx")


def last_bars(page):
    return page.evaluate(
        "[...window.__rimpoUiMessages].reverse().find((m) => m.type === 'bars') || null"
    )


def css_rgba(value):
    """(r, g, b, alpha) of a computed color, `rgb()`/`rgba()` or `color(srgb …)` (color-mix)."""
    numbers = [float(n) for n in re.findall(r"[\d.]+", value)]
    if value.startswith("color(srgb"):
        rgb = [round(n * 255) for n in numbers[:3]]
    else:
        rgb = [round(n) for n in numbers[:3]]
    return (*rgb, numbers[3] if len(numbers) > 3 else 1.0)


def css_hex(rgb):
    """`rgb()` or `color(srgb …)`, which `color-mix` computes to, as `#rrggbb`."""
    scale = 255 if rgb.startswith("color(srgb") else 1
    parts = [int(float(n) * scale + 0.5) for n in re.findall(r"[\d.]+", rgb)[:3]]
    return "#" + "".join(f"{n:02x}" for n in parts)


def top_color(element):
    """The color at the top edge: the first stop of the gradient, or the flat background."""
    return css_hex(element.evaluate(r"""(el) => {
      const style = getComputedStyle(el);
      const stop = style.backgroundImage.match(/(rgba?|color)\([^)]*\)/);
      return stop ? stop[0] : style.backgroundColor;
    }"""))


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
    for label in ("Rooms", "Direct", "Activity", "My day"):
        # A tab with unread rooms is named "<label>, <n> unread".
        expect(nav.get_by_role("link", name=re.compile("^" + label))).to_be_visible()
        expect(nav.get_by_text(label, exact=True)).to_be_visible()

    # On tab roots the system navigation bar takes the content's background, under the pill.
    content = page.get_by_test_id("phone-screen")
    nav_color = css_hex(content.evaluate("(el) => getComputedStyle(el).backgroundColor"))
    expected_bars = {"type": "bars", "navColor": nav_color, "navLightIcons": False,
                     "statusColor": top_color(page.locator("header[data-chrome]").first), "statusLightIcons": False}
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
    assert last_bars(page) == {"type": "bars", "navColor": dark_color, "navLightIcons": True,
                              "statusColor": top_color(page.locator("header[data-chrome]").first),
                              "statusLightIcons": True}
    page.emulate_media(color_scheme="light")

    expect(nav.get_by_role("link", name=re.compile("^Agents"))).to_have_count(0)
    home_index = history_index(page)
    nav.get_by_role("link", name=re.compile("^Direct")).click()
    page.wait_for_url("**/direct/")
    expect(page.get_by_role("heading", name="Direct", exact=True)).to_be_visible()
    assert history_index(page) == home_index + 1, "Rooms -> Direct pushes"
    nav.get_by_role("link", name=re.compile("^Activity")).click()
    page.wait_for_url("**/inbox/")
    assert history_index(page) == home_index + 1, "Direct -> Activity replaces"
    page.go_back()
    page.wait_for_url("**/home/")
    expect(nav).to_be_visible()

    nav.get_by_role("link", name=re.compile("^Activity")).click()
    page.wait_for_url("**/inbox/")
    nav.get_by_role("link", name=re.compile("^Rooms")).click()
    page.wait_for_url("**/home/")
    assert history_index(page) == home_index, "Rooms goes back to its own entry"

    page.goto(web + "/home/search/")
    expect(page.get_by_role("navigation", name="Primary")).to_have_count(0)
    page.context.close()

    desktop = new_page(browser, DESKTOP)
    login(desktop, user, password)
    expect(desktop.get_by_role("navigation", name="Workspace navigation")).to_be_visible()
    expect(desktop.get_by_role("navigation", name="Primary")).to_have_count(0)
    expect(desktop.locator("body")).not_to_have_class(re.compile(r"\bphone-ui\b"))
    desktop_viewport = desktop.evaluate("document.querySelector('meta[name=viewport]').content")
    assert "user-scalable" not in desktop_viewport, desktop_viewport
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
    for entry in (space_name, "Other rooms", "Join or create a space"):
        expect(sheet.get_by_role("button", name=re.compile("^" + re.escape(entry)))).to_be_visible()
    # Direct messages live in the Direct tab, never in the Rooms switcher.
    expect(sheet.get_by_role("button", name=re.compile("^Direct messages"))).to_have_count(0)
    # Only the open space carries its settings, named after it, and back returns to its rooms.
    settings = sheet.get_by_role("button", name=re.compile("^Space settings"))
    expect(settings).to_have_count(1)
    expect(settings).to_have_accessible_name("Space settings: " + space_name)
    settings.click()
    page.wait_for_url(re.compile(r"/lobby/?$"))
    expect(page.get_by_role("heading", name=space_name, level=1)).to_be_visible()
    page.go_back()
    expect(bar.get_by_role("button", name=space_name + ", switch space", exact=True)).to_be_visible()
    switcher.click()
    expect(sheet).to_be_visible()
    page.keyboard.press("Escape")
    expect(sheet).to_have_count(0)

    choose("Other rooms")
    expect(row(random_name)).to_be_visible()
    expect(row(release_name)).to_have_count(0)

    page.reload()
    expect(bar.get_by_role("button", name="Other rooms, switch space", exact=True)).to_be_visible(
        timeout=60000)
    expect(row(random_name)).to_be_visible(timeout=30000)

    # An unread message shows on the row and on the Rooms tab, and Mark as read clears it.
    api(
        f"/rooms/{quote(random_id, safe='')}/send/m.room.message/{stamp}-unread",
        bob["access_token"], {"msgtype": "m.text", "body": "Deploy is out"}, method="PUT",
    )
    random_row = row(random_name)
    expect(random_row).to_contain_text("Deploy is out", timeout=30000)
    expect(random_row.get_by_label("1 unread")).to_be_visible()
    nav = page.get_by_role("navigation", name="Primary")
    expect(nav.get_by_role("link", name=re.compile(r"^Rooms, \d+ unread$"))).to_be_visible()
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
    expect(actions).to_have_count(0)
    expect(random_row.get_by_label("Muted")).to_have_count(0, timeout=30000)
    # Leaving asks a question in the title, says what happens, and Cancel goes back to the actions.
    long_press(page, random_row)
    actions.get_by_role("button", name="Leave", exact=True).click()
    leave = page.get_by_role("dialog", name=f"Leave {random_name}?", exact=True)
    expect(leave).to_contain_text("You will stop getting its messages.")
    leave.get_by_role("button", name="Cancel", exact=True).click()
    expect(actions.get_by_role("button", name="Mute", exact=True)).to_be_visible()
    page.keyboard.press("Escape")
    expect(actions).to_have_count(0)

    page.get_by_role("button", name="New conversation", exact=True).click()
    new = page.get_by_role("dialog", name="New conversation")
    for action in ("New message", "Create room", "Join a room"):
        # "New message" carries a hint after its label.
        expect(new.get_by_role("button", name=re.compile("^" + action + "(?! a)"))).to_be_visible()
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
    """Records incoming horizontal slides in the sign-in sheet."""
    page.evaluate("""() => {
      const sheet = document.querySelector('[data-testid=phone-auth-sheet]');
      window.__stepSlides = 0;
      // Read the animation when its class is attached, even if a busy frame misses its start.
      const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          const elements = mutation.type === 'attributes' ? [mutation.target] : mutation.addedNodes;
          for (const element of elements) {
            if (!(element instanceof HTMLElement)) continue;
            for (const animation of element.getAnimations()) {
              if (!(animation instanceof CSSAnimation)) continue;
              // The production CSS can use translate() in place of translateX().
              const frames = animation.effect.getKeyframes();
              const from = new DOMMatrixReadOnly(frames[0].transform);
              const to = new DOMMatrixReadOnly(frames.at(-1).transform);
              if (from.m41 > 0 && to.m41 === 0 && from.m42 === 0 && to.m42 === 0) {
                window.__stepSlides += 1;
              }
            }
          }
        }
      });
      observer.observe(sheet, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    }""")


def expect_step_slide(page):
    page.wait_for_function("window.__stepSlides > 0")
    page.evaluate("window.__stepSlides = 0")


def sign_in_screen(browser):
    custom = {"homeserverList": [], "allowCustomHomeservers": True, "allowRegistration": True}
    page = new_page(browser, PHONE, custom)
    page_errors = []
    page.on("pageerror", lambda error: page_errors.append(error))
    offer_registration(page)
    page.goto(web + "/login/")
    expect(page.locator("body")).to_have_class(re.compile(r"\bphone-ui\b"), timeout=30000)
    server = page.get_by_role("textbox", name="Server address")
    expect(server).to_be_visible(timeout=30000)
    expect(page.get_by_role("button", name="Continue", exact=True)).to_be_visible()
    # Petrol in every theme, lit from the top edge the status bar continues, and no web footer.
    screen = page.get_by_test_id("phone-auth")
    assert css_hex(screen.evaluate("(el) => getComputedStyle(el).backgroundColor")) == "#182c38"
    assert top_color(screen) == "#24444f"
    expect(page.locator("footer")).to_have_count(0)
    expect(page.get_by_role("link", name="About")).to_have_count(0)
    expect(page.get_by_text("Built on Matrix")).to_have_count(0)
    expect(page.get_by_role("heading", name="Your rooms, on your server", exact=True)).to_be_visible()
    description = page.get_by_text("For a company, a community or a few friends.", exact=True)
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
    assert last_bars(page) == {"type": "bars", "navColor": "#121f27", "navLightIcons": True,
                              "statusColor": "#24444F", "statusLightIcons": True}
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
    login_button = page.locator("form").get_by_role("button", name="Sign in", exact=True)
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
    expect(page.get_by_role("textbox", name="Server address")).to_be_visible(timeout=30000)
    expect(sign_in).to_have_count(0)
    page.get_by_role("textbox", name="Server address").fill(hs)
    page.get_by_role("button", name="Continue", exact=True).click()
    sign_in.click(timeout=30000)
    expect(page.locator("input[name=usernameInput]")).to_be_visible(timeout=30000)
    # Change goes back to the server step with the current server filled in.
    change.click()
    expect(page.get_by_role("textbox", name="Server address")).to_have_value(hs, timeout=30000)
    expect(page.locator("input[name=usernameInput]")).to_have_count(0)
    expect(page.locator("input[name=passwordInput]")).to_have_count(0)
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
    expect(page.get_by_role("heading", name="Your rooms, on your server")).to_be_in_viewport()
    shot(page, "task-18-register.png")
    assert not page_errors, page_errors
    page.context.close()

    # The dark app theme gets the same screen.
    dark = new_page(browser, PHONE, custom, color_scheme="dark")
    dark.goto(web + "/login/")
    expect(dark.get_by_role("textbox", name="Server address")).to_be_visible(timeout=30000)
    for test_id, expected in (("phone-auth", "#182c38"), ("phone-auth-sheet", "#121f27")):
        actual = dark.get_by_test_id(test_id).evaluate(
            "(el) => getComputedStyle(el).backgroundColor")
        assert css_hex(actual) == expected, (test_id, actual)
    dark.context.close()

    # A server fixed by the configuration is never a field: the phone starts on the choose step.
    locked = new_page(browser, PHONE)
    locked.goto(web + "/login/")
    expect(locked.get_by_text(re.sub(r"^https?://", "", hs), exact=True).first).to_be_visible(
        timeout=30000)
    expect(locked.get_by_role("textbox", name="Server address")).to_have_count(0)
    expect(locked.get_by_role("button", name="Continue", exact=True)).to_have_count(0)
    expect(locked.get_by_role("button", name="Create account", exact=True)).to_have_count(0)
    locked.get_by_role("button", name="Sign in", exact=True).click()
    expect(locked.locator("form").get_by_role("button", name="Sign in", exact=True)).to_be_visible(timeout=30000)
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
    print("Phone sign-in: dark sheet on petrol, keyboard, error, steps, register and pt-BR",
          flush=True)


def set_up_secure_messaging(page, password):
    """Turns on cross-signing and secret storage from the desktop settings; returns the key."""
    page.get_by_role("button", name="Settings", exact=True).click()
    page.get_by_role("button", name="Devices & security", exact=True).click()
    enable = page.get_by_role("button", name="Set up", exact=True)
    reset = page.get_by_role("button", name="Secure messaging options", exact=True)
    expect(enable.or_(reset)).to_be_visible(timeout=30000)
    if enable.count():
        enable.click()
    else:
        # Left over from an earlier run: reset it, so this run knows the recovery key.
        reset.click()
        page.get_by_role("button", name="Reset…", exact=True).click()  # the menu item
        expect(page.get_by_text("This can’t be undone.")).to_be_visible()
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
    desktop.get_by_role("button", name="Settings", exact=True).click()
    desktop.get_by_role("button", name="Devices & security", exact=True).click()
    expect(desktop.get_by_text("Not verified", exact=True).first).to_be_visible(timeout=30000)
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
    expect(page.locator("body")).not_to_contain_text(
        re.compile("Unable to decrypt|This device can\u2019t open"))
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
    expect(first.get_by_text("Your other device asked to be verified. Accept only if you started it.")).to_be_visible(
        timeout=30000)
    first.get_by_role("button", name="Accept", exact=True).click()
    emoji = page.get_by_role("list", name="Emoji to compare")
    expect(emoji.get_by_role("listitem")).to_have_count(7, timeout=30000)
    shot(page, "task-10-emoji.png")
    first.get_by_role("button", name="They match", exact=True).click()
    page.get_by_role("button", name="They match", exact=True).click()
    page.wait_for_url("**/home/", timeout=30000)
    expect(banner).to_have_count(0, timeout=30000)
    page.context.close()

    # The first session asks a new phone session to verify: the request arrives on the phone as
    # a bottom sheet, not Cinny's centered dialog, and goes through to the emoji.
    asked = new_page(browser, PHONE)
    login(asked, user, password)
    asked.wait_for_url("**/verify/", timeout=60000)
    asked.get_by_role("button", name="Skip for now", exact=True).click()
    asked.get_by_role("dialog", name="Skip verification?").get_by_role(
        "button", name="Skip", exact=True).click()
    asked.wait_for_url("**/home/")
    asked_device = asked.evaluate("localStorage.getItem('cinny_device_id')")
    asked_name = f"Smoke phone {stamp}"
    api(f"/devices/{quote(asked_device, safe='')}", bob["access_token"],
        {"display_name": asked_name}, method="PUT")
    # The device's card: its name, then its Verify button. The desktop shows the button once it
    # has the new session's keys, and does not refresh an open list: reopen it until it's there.
    asked_verify = first.get_by_text(asked_name, exact=True).locator(
        "xpath=following::button[normalize-space()='Verify'][1]")
    for attempt in range(4):
        first.goto(web + "/home/")
        first.get_by_role("button", name="Settings", exact=True).click(timeout=60000)
        first.get_by_role("button", name="Devices & security", exact=True).click()
        try:
            expect(asked_verify).to_be_visible(timeout=15000)
            break
        except AssertionError:
            if attempt == 3:
                raise
    asked_verify.click()
    incoming = asked.get_by_role("dialog", name="Verify your other device")
    expect(incoming).to_be_visible(timeout=30000)
    assert_no_desktop_chrome(asked)
    accept = incoming.get_by_role("button", name="Accept", exact=True)
    wait_settled(accept)
    assert_touch_target(asked, accept)
    shot(asked, "task-20-incoming-verification.png")
    accept.click()
    expect(incoming.get_by_role("list", name="Emoji to compare").get_by_role(
        "listitem")).to_have_count(7, timeout=30000)
    assert_no_desktop_chrome(asked)
    shot(asked, "task-20-incoming-emoji.png")
    incoming.get_by_role("button", name="They match", exact=True).click()
    first.get_by_role("button", name="They match", exact=True).click()
    expect(incoming.get_by_role("heading", name="Device verified")).to_be_visible(timeout=30000)
    incoming.get_by_role("button", name="Done", exact=True).click()
    expect(incoming).to_have_count(0)
    asked.context.close()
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
    print("Verification prompt, skip, banner, previews, emoji, incoming request sheet and "
          "recovery key verified.", flush=True)


def release_room(alice, bob):
    """Alice's "release" room with Bob in it, found by its alias on later runs (createRoom is
    rate-limited)."""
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
    return room_id


def triage_room(alice, bob):
    """A second room Alice and Bob share ("triage"), for agents that live in several rooms."""
    alias = "#phone-smoke-triage:" + alice["user_id"].split(":", 1)[1]
    try:
        room_id = api("/directory/room/" + quote(alias, safe=""))["room_id"]
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        room_id = api("/createRoom", alice["access_token"], {
            "name": "triage", "preset": "private_chat", "invite": [bob["user_id"]],
            "room_alias_name": "phone-smoke-triage",
        })["room_id"]
    api("/join/" + quote(room_id, safe=""), bob["access_token"], {})
    return room_id


def switch_to_other_rooms(page):
    """Picks "Other rooms" in the tab root's space switcher (the release room lives there)."""
    bar = page.get_by_role("banner")
    bar.get_by_role("button", name=re.compile(r"switch space", re.I)).click(timeout=60000)
    spaces = page.get_by_role("dialog", name="Your spaces")
    spaces.get_by_role("button", name=re.compile("^Other rooms")).click()
    expect(spaces).to_have_count(0)


def find_room_row(page, name="release"):
    """From Rooms, switches to "Other rooms" and returns the row of the room with this name."""
    switch_to_other_rooms(page)
    row = page.get_by_role("button", name=re.compile("^" + re.escape(name) + r"(?![-\w])"))
    try:
        expect(row).to_be_visible(timeout=10000)
    except AssertionError:
        # The list is virtualized: on a long-lived dev account an older room sits further down.
        for _ in range(40):
            if row.count():
                break
            page.mouse.move(PHONE["width"] / 2, PHONE["height"] / 2)
            page.mouse.wheel(0, 600)
            page.wait_for_timeout(150)
        row.scroll_into_view_if_needed(timeout=30000)
        expect(row).to_be_visible(timeout=30000)
    return row


def room_flow(browser):
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    room_id = release_room(alice, bob)

    page = new_page(browser, PHONE)
    login(page, user, password)
    bar = page.get_by_role("banner")
    release_row = find_room_row(page)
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
    # A sender without a picture shows the initial of their name, as phone lists do.
    expect(page.locator(f'button[data-user-id="{alice["user_id"]}"]').first).to_have_text(
        re.compile(r"^\s*a\s*$", re.I))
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

    # The pill field holds Emoji on its left and Attach on its right.
    # The row holds the field, then the send button while there is text.
    field_box = composer.locator("[data-phone-row] > div").first.bounding_box()
    text_box = field.bounding_box()
    emoji_box = composer.get_by_role("button", name="Emoji", exact=True).bounding_box()
    attach_box = composer.get_by_role("button", name="Attach", exact=True).bounding_box()
    assert field_box["x"] <= emoji_box["x"] and emoji_box["x"] + emoji_box["width"] <= text_box["x"] + 1, (
        field_box, emoji_box, text_box)
    assert text_box["x"] + text_box["width"] <= attach_box["x"] + 1, (text_box, attach_box)
    assert attach_box["x"] + attach_box["width"] <= field_box["x"] + field_box["width"] + 1, (
        attach_box, field_box)

    # The emoji board is a bottom sheet, not a popout; picking one puts it in the field, and
    # system back closes the sheet first and stays in the room.
    composer.get_by_role("button", name="Emoji", exact=True).click()
    emoji_sheet = page.get_by_role("dialog", name="Emoji")
    expect(emoji_sheet).to_be_visible()
    emoji_search = emoji_sheet.get_by_placeholder("Search", exact=True)
    expect(emoji_search).to_be_visible()
    page.wait_for_timeout(400)  # the slide-up settles
    sheet_box = emoji_sheet.bounding_box()
    assert sheet_box["x"] == 0 and sheet_box["width"] == PHONE["width"], sheet_box
    assert abs(sheet_box["y"] + sheet_box["height"] - PHONE["height"]) <= 1, sheet_box
    radius = emoji_sheet.evaluate("(el) => parseFloat(getComputedStyle(el).borderTopLeftRadius)")
    assert radius == 28, radius
    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        shot(page, f"task-19-emoji-sheet-{scheme}.png")
    page.emulate_media(color_scheme="light")
    page.go_back()
    expect(emoji_sheet).to_have_count(0)
    assert page.url == room_url, page.url
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible()
    composer.get_by_role("button", name="Emoji", exact=True).click()
    expect(emoji_sheet).to_be_visible()
    emoji_search.fill("rocket")
    emoji_sheet.get_by_role("button", name=re.compile("rocket", re.I)).first.click()
    expect(emoji_sheet).to_have_count(0)
    expect(field).to_contain_text("🚀")
    expect(send).to_be_visible()
    field.click()
    page.keyboard.press("Control+a")
    page.keyboard.press("Backspace")
    expect(send).to_have_count(0)
    page.wait_for_function("!(window.history.state && window.history.state.rimpoLayer)")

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
    assert page.url == room_url, page.url

    # Long-press opens the actions sheet; back closes it and stays in the room.
    press_hello()
    for action in ("Reply", "Copy text", "Forward", "Save", "Edit", "Delete"):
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
    for group in ("Who can read", "Pinned", "Files", "People"):
        expect(page.get_by_role("heading", name=group, exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Leave room", exact=True)).to_be_visible()
    shot(page, "task-11-room-info.png")
    # One value of several is a radio choice, and "Default" says what it stands for.
    page.get_by_role("button", name="Notifications", exact=True).click()
    choice = page.get_by_role("dialog", name="Notifications", exact=True)
    expect(choice.get_by_role("radio")).to_have_count(4)
    expect(choice.get_by_role("radio", name=re.compile("^Default"), checked=True)
           ).to_contain_text("Follows your notification settings")
    page.keyboard.press("Escape")
    expect(choice).to_have_count(0)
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
    # The pinned message's row opens it.
    pinned.get_by_role("button").filter(has_text="hello phone").click()
    expect(pinned).to_have_count(0)
    page.wait_for_url(re.compile(re.escape(room_url.rstrip("/")) + r"/(\$|%24)[^/]+/?$"))
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible()
    page.go_back()
    page.wait_for_url("**/home/")
    page.wait_for_function("!(window.history.state && window.history.state.rimpoLayer)")
    assert history_index(page) == home_index, "back from a pinned message leaves the room"

    # Keyboard: with the IME open, the composer sits right above it and a new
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

def thread_flow(browser):
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    # Screenshots want a short room that fits one screen; otherwise reuse "release" (createRoom
    # is rate-limited).
    room_name = f"blueteam-{stamp}" if os.environ.get("PHONE_SMOKE_SHOTS") else "release"
    if room_name == "release":
        room_id = release_room(alice, bob)
    else:
        room_id = api("/createRoom", alice["access_token"], {
            "name": room_name, "preset": "private_chat", "invite": [bob["user_id"]],
        })["room_id"]
        api("/join/" + quote(room_id, safe=""), bob["access_token"], {})
    room = quote(room_id, safe="")
    display = api(f"/profile/{quote(alice['user_id'], safe='')}/displayname", alice["access_token"]
                  ).get("displayname") or user

    # Bob is the room's agent for this session: his answer, with its report, is an agent card.
    answer_id = api(f"/rooms/{room}/send/m.room.message/{stamp}-agent", bob["access_token"], {
        "msgtype": "m.notice", "body": "CVE-2025-15660 affects Redis 7.2 on two hosts.",
        "format": "org.matrix.custom.html",
        "formatted_body": "<code>CVE-2025-15660</code> affects Redis 7.2 on two hosts.",
    }, method="PUT")["event_id"]
    api(f"/rooms/{room}/send/com.rimpo.agent.report/{stamp}-agent-report", bob["access_token"], {
        "version": 1, "status": "completed", "provider": "openrouter", "model": "test/model",
        "execution_id": "b" * 64, "m.relates_to": {"rel_type": "m.reference", "event_id": answer_id},
    }, method="PUT")
    # Alice starts a thread root; Bob replies in the thread, then mentions Alice in the room.
    root_text = f"thread root {stamp}"
    root_id = api(f"/rooms/{room}/send/m.room.message/{stamp}-root", alice["access_token"],
                  {"msgtype": "m.text", "body": root_text}, method="PUT")["event_id"]
    reply_text = f"thread reply {stamp}"
    api(f"/rooms/{room}/send/m.room.message/{stamp}-reply", bob["access_token"], {
        "msgtype": "m.text", "body": reply_text,
        "m.relates_to": {"rel_type": "m.thread", "event_id": root_id, "is_falling_back": True,
                         "m.in_reply_to": {"event_id": root_id}},
    }, method="PUT")
    mention_text = f"can you take the patch window {stamp}?"
    api(f"/rooms/{room}/send/m.room.message/{stamp}-mention", bob["access_token"], {
        "msgtype": "m.text", "body": f"{display}: {mention_text}",
        "format": "org.matrix.custom.html",
        "formatted_body": f'<a href="https://matrix.to/#/{alice["user_id"]}">{display}</a>: '
                          f"{mention_text}",
        "m.mentions": {"user_ids": [alice["user_id"]]},
    }, method="PUT")

    page = new_page(browser, PHONE, client_config={"agents": [{
        "matrixUserId": bob["user_id"], "name": "Sentinel", "roomIds": [room_id],
        "provider": "openrouter"}]})
    login(page, user, password)
    bar = page.get_by_role("banner")
    release_row = find_room_row(page, room_name)
    home_index = history_index(page)
    release_row.click()
    expect(bar.get_by_role("heading", name=room_name, exact=True)).to_be_visible(timeout=30000)
    room_url = page.url
    messages = page.locator("[data-message-id]")

    # The root shows a one-line summary: stacked 20 dp faces and "1 reply" in mint. The reply
    # itself stays out of the room timeline.
    root_row = page.locator(f'[data-message-id="{root_id}"]')
    expect(root_row).to_contain_text(root_text, timeout=30000)
    summary = root_row.get_by_role("button", name=re.compile(r"^Open thread"))
    expect(summary).to_be_visible(timeout=30000)
    expect(summary.locator("[data-thread-count]")).to_have_text("1 reply")
    # Main's unread dot depends on the server's thread notification counts, which this client
    # does not request, so it is only reported here; it must be gone once the thread is read.
    print("Thread summary unread before opening:",
          summary.locator("[data-thread-unread]").count() > 0, flush=True)
    faces = summary.locator("[data-thread-face]")
    expect(faces).to_have_count(1)
    # A replier without a picture shows the initial of their name, as phone lists do.
    expect(faces.first).to_have_text(re.compile(r"^\s*b\s*$", re.I))
    for part in (faces.first, faces.first.locator(":scope > *").first):
        face = part.bounding_box()
        assert round(face["width"]) == 20 and round(face["height"]) == 20, face
    count = summary.locator("[data-thread-count]")
    assert count.bounding_box()["height"] <= 24, count.bounding_box()
    summary_box = summary.bounding_box()
    assert summary_box["height"] >= 48, summary_box
    mint = css_hex(count.evaluate("(el) => getComputedStyle(el).color"))
    assert mint != CORAL, mint
    expect(messages.filter(has_text=reply_text)).to_have_count(0)

    # The mention of Alice is coral text on a coral tint; the agent's answer is an inset card
    # with a mint title row, and its code uses the mono font.
    mention = page.locator(f'[data-mention-id="{alice["user_id"]}"][data-mention-self]').last
    agent_card = page.locator(f'[data-message-id="{answer_id}"] [data-agent-card]')
    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        page.wait_for_timeout(300)
        expect(mention).to_be_visible(timeout=30000)
        red, green, blue, alpha = css_rgba(
            mention.evaluate("(el) => getComputedStyle(el).backgroundColor"))
        assert red > green > blue and alpha > 0, (scheme, red, green, blue, alpha)
        red, green, blue, _ = css_rgba(mention.evaluate("(el) => getComputedStyle(el).color"))
        assert red > green > blue, (scheme, red, green, blue)
        expect(agent_card).to_be_visible(timeout=30000)
        title = agent_card.locator("[data-agent-card-title]")
        expect(title).to_contain_text("OpenRouter · test/model")
        summary_mint = css_hex(count.evaluate("(el) => getComputedStyle(el).color"))
        assert css_hex(title.evaluate("(el) => getComputedStyle(el).color")) == summary_mint
        assert agent_card.evaluate("(el) => getComputedStyle(el).borderTopWidth") == "1px"
        code = agent_card.locator("code").first
        assert "JetBrains Mono" in code.evaluate("(el) => getComputedStyle(el).fontFamily")
        root_row.scroll_into_view_if_needed()
        page.mouse.move(0, 0)
        shot(page, f"task-19-room-{scheme}.png")
    page.emulate_media(color_scheme="light")

    # Day separators are centered chips.
    chip = page.locator("[data-day-chip]").last
    expect(chip).to_have_count(1)
    chip.scroll_into_view_if_needed()
    chip_box = chip.bounding_box()
    # Centered in the timeline's width (a desktop browser's scrollbar takes some of the screen).
    row_box = chip.locator("xpath=..").bounding_box()
    assert abs(chip_box["x"] + chip_box["width"] / 2 - (row_box["x"] + row_box["width"] / 2)) <= 1
    assert row_box["width"] >= PHONE["width"] - 20, row_box
    assert chip_box["width"] < PHONE["width"] / 2, chip_box
    # Retried: scrolling up loads older rows, and the timeline may re-render the chip.
    expect(chip).to_have_css("font-size", "12px")
    expect(chip).to_have_css("border-top-left-radius", re.compile(r"^([1-9]\d+)(\.\d+)?px$"))
    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        shot(page, f"task-19-day-chip-{scheme}.png")
    page.emulate_media(color_scheme="light")
    # The timeline only keeps a window of rows: back to the latest ones, through "Jump to
    # Latest" once older rows replaced them, or by scrolling down while they are still there.
    jump = page.get_by_role("button", name="Jump to Latest")
    for _ in range(15):
        if root_row.is_visible():
            break
        if jump.count() and jump.first.is_visible():
            jump.first.click()
        else:
            page.mouse.move(PHONE["width"] / 2, PHONE["height"] / 2)
            page.mouse.wheel(0, 4000)
        time.sleep(1)
    expect(root_row).to_be_visible(timeout=30000)

    # The composer while typing: the mint send circle appears.
    composer = page.locator("[data-phone-composer]")
    field = composer.locator("[contenteditable=true]")
    send = composer.get_by_role("button", name="Send", exact=True)
    field.click()
    typed = "Starting tonight, runbook to follow"
    page.keyboard.type(typed)
    expect(send).to_be_visible()
    # Send pops in: measure it once it has settled.
    page.wait_for_function("(e) => e.getAnimations().length === 0", arg=send.element_handle())
    send_box = send.bounding_box()
    assert round(send_box["width"]) == 48 and round(send_box["height"]) == 48, send_box
    page.mouse.move(0, 0)
    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        shot(page, f"task-19-composer-{scheme}.png")
    page.emulate_media(color_scheme="light")
    field.click()
    page.keyboard.press("End")
    for _ in typed:
        page.keyboard.press("Backspace")
    expect(send).to_have_count(0)

    # Tapping the summary pushes the thread screen; the desktop thread panel never mounts.
    root_row.scroll_into_view_if_needed()
    summary.click()
    page.wait_for_url(re.compile(r"/thread/(\$|%24)[^/]+/$"))
    thread_url = page.url
    assert room_url.rstrip("/").rsplit("/", 1)[0] in thread_url, (room_url, thread_url)
    expect(bar.get_by_role("heading", name="Thread", exact=True)).to_be_visible()
    expect(bar).to_contain_text(room_name)
    expect(page.get_by_role("complementary", name="Thread")).to_have_count(0)
    expect(page.get_by_text(reply_text, exact=True)).to_be_visible(timeout=30000)
    expect(page.get_by_text(root_text, exact=True)).to_be_visible()

    # The thread has the same phone composer; a reply sent from it goes into the thread.
    expect(composer).to_be_visible()
    expect(send).to_have_count(0)
    phone_reply = f"phone thread reply {stamp}"
    field.click()
    page.keyboard.type(phone_reply)
    expect(send).to_be_visible()
    send.click()
    expect(send).to_have_count(0)
    expect(messages.filter(has_text=phone_reply)).to_have_count(1, timeout=30000)
    for _ in range(50):
        chunk = api(f"/rooms/{room}/relations/{quote(root_id, safe='')}/m.thread",
                    alice["access_token"], version="v1")["chunk"]
        if any(event.get("content", {}).get("body") == phone_reply for event in chunk):
            break
        page.wait_for_timeout(200)
    else:
        raise AssertionError("the phone reply is not in the thread")
    # The focused field keeps its plain pill: no inset focus ring along its rounded edge.
    field.click()
    pill = composer.locator("[data-phone-row] > div").first
    assert pill.evaluate("(el) => getComputedStyle(el).boxShadow") == "none"
    # "Also send to the room" is a 48 dp row with a switch.
    also_send = composer.get_by_role("switch", name=f"Also send to #{room_name}")
    expect(also_send).to_have_attribute("aria-checked", "false")
    assert also_send.bounding_box()["height"] >= 48, also_send.bounding_box()
    also_send.click()
    expect(also_send).to_have_attribute("aria-checked", "true")
    also_send.click()
    expect(also_send).to_have_attribute("aria-checked", "false")
    page.mouse.move(0, 0)
    page.locator("body").evaluate("() => document.activeElement && document.activeElement.blur()")
    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        shot(page, f"task-19-thread-{scheme}.png")
    page.emulate_media(color_scheme="light")

    # The same long-press sheet and emoji sheet; back closes each and stays in the thread.
    sheet = page.get_by_role("dialog", name="Message actions")
    long_press(page, page.get_by_text(phone_reply, exact=True))
    expect(sheet).to_be_visible()
    expect(sheet.get_by_role("button", name="Reply", exact=True)).to_be_visible()
    page.go_back()
    expect(sheet).to_have_count(0)
    assert page.url == thread_url, page.url
    composer.get_by_role("button", name="Emoji", exact=True).click()
    emoji_sheet = page.get_by_role("dialog", name="Emoji")
    expect(emoji_sheet).to_be_visible()
    page.go_back()
    expect(emoji_sheet).to_have_count(0)
    assert page.url == thread_url, page.url

    # Back returns to the room, where the summary now counts two replies and is read; back
    # again returns to Rooms.
    page.go_back()
    page.wait_for_url(room_url)
    expect(bar.get_by_role("heading", name=room_name, exact=True)).to_be_visible()
    expect(summary.locator("[data-thread-count]")).to_have_text(
        re.compile(r"^\s*2 replies\s*$"), timeout=30000)
    expect(summary.locator("[data-thread-unread]")).to_have_count(0)
    page.go_back()
    page.wait_for_url("**/home/")
    page.wait_for_function("!(window.history.state && window.history.state.rimpoLayer)")
    assert history_index(page) == home_index, "the thread and the room leave no entries behind"

    # "Reply in thread" from the message sheet starts a thread on a message that has none: the
    # thread screen opens with its composer focused, and back returns to the room.
    release_row.click()
    expect(bar.get_by_role("heading", name=room_name, exact=True)).to_be_visible(timeout=30000)
    mention_row = messages.filter(has_text=mention_text).last
    long_press(page, mention_row.get_by_text("patch window", exact=False).last)
    mention_id = mention_row.get_attribute("data-message-id")
    long_press(page, mention_row)
    expect(sheet).to_be_visible()
    sheet.get_by_role("button", name="Reply in thread", exact=True).click()
    expect(sheet).to_have_count(0)
    page.wait_for_url(re.compile(r"/thread/(\$|%24)[^/]+/$"))
    assert unquote(page.url).rstrip("/").endswith(mention_id), page.url
    expect(bar.get_by_role("heading", name="Thread", exact=True)).to_be_visible()
    page.wait_for_function(
        "() => document.activeElement && document.activeElement.isContentEditable", timeout=10000)
    started = f"started from the sheet {stamp}"
    page.keyboard.type(started)
    send.click()
    expect(messages.filter(has_text=started)).to_have_count(1, timeout=30000)
    page.go_back()
    page.wait_for_url(room_url)
    page.wait_for_function("!(window.history.state && window.history.state.rimpoLayer)")
    expect(mention_row.get_by_role("button", name=re.compile(r"^Open thread")).locator(
        "[data-thread-count]")).to_have_text(re.compile(r"^\s*1 reply\s*$"), timeout=30000)
    # "New messages" is a quiet mint rule, not main's solid green badge.
    expect(page.get_by_text("New Messages", exact=True)).to_have_count(0)
    page.go_back()
    page.wait_for_url("**/home/")
    assert history_index(page) == home_index, "the sheet's thread leaves no entries behind"

    # A desktop thread link (`?thread=`) opens the phone thread screen. It is a cold load:
    # the back arrow falls back to the thread's room, then to Rooms.
    page.goto(room_url + "?thread=" + quote(root_id, safe=""))
    page.wait_for_url(re.compile(r"/thread/(\$|%24)[^/]+/$"), timeout=60000)
    assert page.url == thread_url, (page.url, thread_url)
    expect(page.get_by_text(reply_text, exact=True)).to_be_visible(timeout=60000)
    bar.get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url(room_url + "/")
    expect(bar.get_by_role("heading", name=room_name, exact=True)).to_be_visible()
    bar.get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url("**/home/")
    # A cold link straight to the thread, too.
    page.goto(thread_url)
    expect(bar.get_by_role("heading", name="Thread", exact=True)).to_be_visible(timeout=60000)
    bar.get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url(room_url + "/")

    # The start of a room is a phone intro: centered avatar, name, a muted "Created by" line and
    # a 48 dp "Invite people" pill, not Cinny's card with its white "Invite Member" button.
    start_alias = "#phone-smoke-start:" + alice["user_id"].split(":", 1)[1]
    try:
        api("/directory/room/" + quote(start_alias, safe=""))
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        api("/createRoom", alice["access_token"], {
            "name": "start", "preset": "private_chat", "room_alias_name": "phone-smoke-start",
        })
    page.goto(web + "/home/")
    find_room_row(page, "start").click()
    expect(bar.get_by_role("heading", name="start", exact=True)).to_be_visible(timeout=30000)
    intro = page.locator("[data-phone-intro]")
    expect(intro).to_be_visible(timeout=30000)
    expect(intro.get_by_role("heading", name="start", exact=True)).to_be_visible()
    expect(intro).to_contain_text("Created by")
    expect(page.get_by_text("Invite Member", exact=True)).to_have_count(0)
    invite = intro.get_by_role("button", name="Invite people", exact=True)
    wait_settled(invite)  # the push slide settles before measuring
    invite_box = invite.bounding_box()
    intro_box = intro.bounding_box()
    assert invite_box["height"] >= 48, invite_box
    assert abs(invite_box["x"] + invite_box["width"] / 2
               - (intro_box["x"] + intro_box["width"] / 2)) <= 1, (invite_box, intro_box)
    page.mouse.move(0, 0)
    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        shot(page, f"task-19-intro-{scheme}.png")
    page.emulate_media(color_scheme="light")
    invite.click()
    # The native invite sheet; back closes it and stays in the room.
    invite_sheet = page.get_by_role("dialog", name="Invite to start")
    expect(invite_sheet.get_by_role("textbox", name="Name or address", exact=True)).to_be_visible()
    assert_no_desktop_chrome(page)
    page.go_back()
    expect(invite_sheet).to_have_count(0)
    page.context.close()
    print("Thread summary, thread screen, thread reply, day chips, mentions, agent card and "
          "back stack verified.", flush=True)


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
    # The title names the open space; tapping it switches.
    title = bar.get_by_role("heading", level=1)
    switch = bar.get_by_role("button", name=re.compile(r"switch space"))
    expect(switch).to_be_visible(timeout=60000)
    switch.click()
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
        # Large title, on a header that fades into the list in both themes.
        assert title.evaluate("(el) => getComputedStyle(el).fontSize") == "26px"
        fade = css_hex(re.findall(r"(?:rgba?|color)\([^)]*\)", bar.evaluate(
            "(el) => getComputedStyle(el).backgroundImage"))[-1])
        assert fade == css_hex(bar.evaluate("(el) => getComputedStyle(el).backgroundColor")), (scheme, fade)
        assert top_color(bar) != fade, scheme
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
    pt = skip_screen_copies(context.new_page())
    login(pt, user, password, locale="pt-BR")
    pt_nav = pt.get_by_role("navigation", name=PT_BR["Phone"]["nav"]["label"])
    tabs = PT_BR["Phone"]["tabs"]
    for key in ("chats", "direct", "activity"):
        expect(pt_nav.get_by_text(tabs[key], exact=True)).to_be_visible(timeout=60000)
    # The title names the open space, and the switcher is labelled in pt-BR.
    expect(pt.get_by_role("banner").get_by_role(
        "button", name=re.compile(re.escape(
            PT_BR["Phone"]["conversations"]["switch_space"].replace("{{name}}", "")) + "$"))).to_be_visible()
    context.close()
    print("Visual v2: pill nav and FAB, large title, chips, badge colors, search and pt-BR "
          "verified.", flush=True)


def open_agents_tab(page):
    """From Rooms, picks "Other rooms" (where the agents' rooms live) and opens Agents from the
    header's Bot button."""
    switch_to_other_rooms(page)
    page.get_by_role("banner").get_by_role("button", name="Agents", exact=True).click()
    page.wait_for_url("**/agents/")
    expect(page.get_by_role("banner").get_by_role("heading", name="Agents", exact=True)
           ).to_be_visible()


def shots_light_and_dark(page, name):
    page.mouse.move(0, 0)
    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        shot(page, f"{name}-{scheme}.png")
    page.emulate_media(color_scheme="light")


def agents_tab(browser):
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    room_id = release_room(alice, bob)
    triage_id = triage_room(alice, bob)
    room = quote(room_id, safe="")
    # Bob stands in for the agent "Sentinel": one answer with its completed report is the
    # recent activity.
    answer_id = api(f"/rooms/{room}/send/m.room.message/{stamp}-agents-answer",
                    bob["access_token"], {"msgtype": "m.notice", "body": "Release notes are ready."},
                    method="PUT")["event_id"]
    api(f"/rooms/{room}/send/com.rimpo.agent.report/{stamp}-agents-report", bob["access_token"], {
        "version": 1, "status": "completed", "provider": "openrouter", "model": "test/model",
        "execution_id": "c" * 64, "m.relates_to": {"rel_type": "m.reference", "event_id": answer_id},
    }, method="PUT")
    static = {"agents": [{"matrixUserId": bob["user_id"], "name": "Sentinel",
                          "roomIds": [room_id], "provider": "openrouter"}]}
    gateway_config = {**static, "agentManager": {"homeserverUrl": hs,
                                                 "gatewayUrl": "https://gateway.invalid"}}
    unavailable = "Agent directory unavailable"
    sentinel_row = re.compile(r"^Sentinel AI\b")
    activity_row = re.compile(r"^Sentinel replied in #release")

    # 1. Static config only: the configured agent with its AI tag, no unavailable row, no FAB.
    page = new_page(browser, PHONE, client_config=static)
    login(page, user, password)
    open_agents_tab(page)
    row = page.get_by_role("button", name=sentinel_row)
    expect(row).to_be_visible(timeout=30000)
    expect(row.locator("[data-ai-tag]")).to_have_text("AI")
    expect(row).to_contain_text("1 room")
    expect(page.get_by_text(unavailable)).to_have_count(0)
    expect(page.get_by_role("button", name="New conversation", exact=True)).to_have_count(0)
    expect(page.get_by_role("heading", name="Recent activity", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name=activity_row).first).to_contain_text("OpenRouter")
    expect(page.get_by_role("button", name="Manage agents")).to_have_count(0)

    # The detail: rooms, provider, and "Ask in a room" opens the room with the request sheet.
    row.click()
    page.wait_for_url(re.compile(r"/agents/[^/]+/$"))
    detail_url = page.url
    bar = page.get_by_role("banner")
    expect(bar.get_by_role("heading", name="Sentinel", exact=True)).to_be_visible()
    expect(page.get_by_role("navigation", name="Primary")).to_have_count(0)
    expect(page.get_by_text("OpenRouter", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name=re.compile(r"^#release(?![-\w])"))).to_be_visible()
    page.get_by_role("button", name="Ask in a room", exact=True).click()
    ask = page.get_by_role("dialog", name="Ask an agent")
    expect(ask).to_be_visible(timeout=30000)
    expect(ask).to_contain_text("Sentinel")
    expect(page.get_by_role("banner").get_by_role("heading", name="release", exact=True)
           ).to_be_visible()
    room_url = page.url
    page.go_back()
    expect(ask).to_have_count(0)
    assert page.url == room_url, page.url
    page.go_back()
    page.wait_for_url(detail_url)
    page.get_by_role("banner").get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url("**/agents/")

    # Recent activity opens the answer in its room.
    page.get_by_role("button", name=activity_row).first.click()
    page.wait_for_url(re.compile(re.escape(quote(answer_id, safe=""))))
    expect(page.locator(f'[data-message-id="{answer_id}"]')).to_be_visible(timeout=30000)
    page.go_back()
    page.wait_for_url("**/agents/")
    # Agents is pushed over Rooms: its back returns there.
    page.get_by_role("banner").get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url("**/home/")
    expect(page.get_by_role("navigation", name="Primary")).to_be_visible()
    page.context.close()

    # 2. A Gateway is configured but unreachable: the static agents with an inline note, one
    # request, one retry on focus, and no loop.
    page = new_page(browser, PHONE, client_config=gateway_config)
    calls = []

    def down(route):
        if route.request.url.endswith("/directory/agents"):
            calls.append(route.request.url)
        route.fulfill(status=503, body="")

    page.context.route("**/rimpo-gateway/**", down)
    login(page, user, password)
    open_agents_tab(page)
    expect(page.get_by_text(unavailable, exact=True)).to_be_visible(timeout=30000)
    expect(page.get_by_role("button", name=sentinel_row)).to_be_visible()
    expect(page.get_by_role("button", name="Manage agents")).to_have_count(0)
    page.wait_for_timeout(1500)
    first = len(calls)
    assert first >= 1, calls
    for _ in range(3):
        page.evaluate("window.dispatchEvent(new Event('focus'))")
        page.wait_for_timeout(500)
    page.wait_for_timeout(1500)
    assert len(calls) == first + 1, (first, calls)
    expect(page.get_by_text(unavailable, exact=True)).to_be_visible()
    shots_light_and_dark(page, "task-12-unavailable")
    page.context.close()

    # 3. The Gateway answers: descriptions and models, and admins get "Manage agents".
    def gateway(route):
        path = route.request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0]
        if path == "/directory/agents":
            route.fulfill(json=[{
                "id": "sentinel", "name": "Sentinel", "matrixUserId": bob["user_id"],
                "description": "Writes release notes and triages incidents",
                "provider": "openrouter", "model": "test/model",
                "roomIds": [room_id, triage_id],
            }])
        elif path == "/agents":
            route.fulfill(json=[])
        elif path.startswith("/rooms/") and path.endswith("/agents"):
            route.fulfill(json=[{"matrixUserId": bob["user_id"], "name": "Sentinel",
                                 "provider": "openrouter"}])
        else:
            route.fulfill(status=404, body="")

    page = new_page(browser, PHONE, client_config=gateway_config)
    page.context.route("**/rimpo-gateway/**", gateway)
    login(page, user, password)
    open_agents_tab(page)
    row = page.get_by_role("button", name=sentinel_row)
    expect(row).to_contain_text("Writes release notes", timeout=30000)
    # The room count is never cut off, however long the description.
    count = row.get_by_text("2 rooms", exact=True)
    expect(count).to_be_visible()
    assert count.evaluate("(e) => e.scrollWidth <= e.clientWidth"), "room count truncated"
    expect(page.get_by_text(unavailable)).to_have_count(0)
    manage = page.get_by_role("button", name="Manage agents")
    expect(manage).to_be_visible(timeout=30000)
    shots_light_and_dark(page, "task-12-agents")

    row.click()
    page.wait_for_url("**/agents/sentinel/")
    expect(page.get_by_text("test/model", exact=True)).to_be_visible()
    expect(page.get_by_text("Writes release notes and triages incidents")).to_be_visible()
    shots_light_and_dark(page, "task-12-detail")

    # Two rooms: "Ask in a room" asks which one first, and the room replaces the sheet's entry.
    detail_url = page.url
    page.get_by_role("button", name="Ask in a room", exact=True).click()
    choose = page.get_by_role("dialog", name="Choose a room")
    expect(choose).to_be_visible()
    expect(choose.get_by_role("button", name=re.compile(r"^#release(?![-\w])"))).to_be_visible()
    shots_light_and_dark(page, "task-12-choose-room")
    choose.get_by_role("button", name=re.compile(r"^#triage(?![-\w])")).click()
    ask = page.get_by_role("dialog", name="Ask an agent")
    expect(ask).to_be_visible(timeout=30000)
    expect(page.get_by_role("banner").get_by_role("heading", name="triage", exact=True)
           ).to_be_visible()
    page.go_back()
    expect(ask).to_have_count(0)
    page.go_back()
    page.wait_for_url(detail_url)
    expect(choose).to_have_count(0)
    page.go_back()
    page.wait_for_url("**/agents/")

    manage.click()
    page.wait_for_url("**/agents-manage/")
    bar = page.get_by_role("banner")
    expect(bar.get_by_role("heading", name="Manage agents", exact=True)).to_be_visible()
    expect(page.get_by_text("No agents yet", exact=False)).to_be_visible(timeout=30000)
    expect(page.get_by_role("navigation", name="Primary")).to_have_count(0)
    bar.get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url("**/agents/")
    page.context.close()
    print("Agents tab: static fallback, unavailable Gateway with one retry, directory, detail, "
          "Ask in a room (one room and a choice of two), recent activity and Manage agents "
          "verified.", flush=True)


def agents_manage(browser):
    """The phone Agent Manager against a mocked Gateway admin API: list, editor, pickers,
    slider, rooms, save, the discard question, inline errors and delete."""
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    room_id = release_room(alice, bob)
    triage_id = triage_room(alice, bob)
    store = {"sentinel": {
        "id": "sentinel", "matrix_user_id": bob["user_id"], "name": "Sentinel",
        "description": "Writes release notes", "system_prompt": "You write release notes.\n" * 3,
        "model": "test/model", "provider": "openrouter", "temperature": 1.5, "max_tokens": 512,
        "daily_request_limit": 20, "enabled": True,
        "rooms": {room_id: {"share_with_provider": "openrouter",
                            "allowed_senders": [alice["user_id"]]}},
    }}
    writes = []

    def gateway(route):
        request = route.request
        path = request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0]
        if path == "/directory/agents":
            route.fulfill(json=[{
                "id": a["id"], "name": a["name"], "matrixUserId": a["matrix_user_id"],
                "description": a["description"], "provider": a["provider"], "model": a["model"],
                "roomIds": list(a["rooms"]),
            } for a in store.values()])
        elif path == "/agents" and request.method == "GET":
            route.fulfill(json=list(store.values()))
        elif path.startswith("/agents/") and request.method == "PUT":
            body = json.loads(request.post_data)
            writes.append(("PUT", path, body))
            store[body["id"]] = body
            route.fulfill(json=body)
        elif path.startswith("/agents/") and request.method == "DELETE":
            writes.append(("DELETE", path, None))
            store.pop(unquote(path.split("/")[2]), None)
            route.fulfill(status=204, body="")
        elif path.startswith("/rooms/") and path.endswith("/agents"):
            route.fulfill(json=[])
        else:
            route.fulfill(status=404, body="")

    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    page = new_page(browser, PHONE, client_config=config)
    page.context.route("**/rimpo-gateway/**", gateway)
    login(page, user, password)
    open_agents_tab(page)
    page.get_by_role("button", name="Manage agents").click(timeout=30000)
    page.wait_for_url("**/agents-manage/")
    bar = page.get_by_role("banner")

    # The list: 72 dp rows with the avatar, name, AI tag, model and room count.
    row = page.get_by_role("button", name=re.compile(r"^Sentinel AI\b"))
    expect(row).to_contain_text("test/model", timeout=30000)
    expect(row).to_contain_text("1 room")
    assert round(row.bounding_box()["height"]) == 72, row.bounding_box()
    expect(bar.get_by_role("button", name="New agent", exact=True)).to_be_visible()
    expect(page.locator("select")).to_have_count(0)
    shots_light_and_dark(page, "task-12-manage")

    # The editor: grouped fields, Save off until something changes, no native widgets.
    row.click()
    page.wait_for_url("**/agents-manage/sentinel/")
    expect(bar.get_by_role("heading", name="Sentinel", exact=True)).to_be_visible()
    save = bar.get_by_role("button", name="Save", exact=True)
    expect(save).to_be_disabled()
    expect(page.locator("select")).to_have_count(0)
    resizes = page.locator("textarea").evaluate_all(
        "(areas) => areas.map((a) => getComputedStyle(a).resize)")
    assert len(resizes) >= 2 and set(resizes) == {"none"}, resizes
    agent_id = page.get_by_label("Agent ID", exact=True)
    expect(agent_id).to_have_attribute("readonly", "")
    name = page.get_by_label("Name", exact=True)
    assert round(name.bounding_box()["height"]) >= 56, name.bounding_box()
    expect(page.get_by_role("switch", name=re.compile(r"^#release"))).to_have_attribute(
        "aria-checked", "true")
    triage = page.get_by_role("switch", name=re.compile(r"^#triage"))
    expect(triage).to_have_attribute("aria-checked", "false")
    expect(page.get_by_text("1.5", exact=True)).to_be_visible()
    shots_light_and_dark(page, "task-12-manage-edit")

    name.fill("Sentinel Prime")
    assert_keyboard_leaves(page, page.get_by_label("Temperature", exact=True), save,
                           "phone-agent-keyboard.png")
    last = page.locator("input[inputmode], textarea").last
    last.scroll_into_view_if_needed()
    assert_keyboard_leaves(page, last, save, "phone-agent-last-field-keyboard.png")
    expect(save).to_be_enabled()
    expect(bar.get_by_role("heading", name="Sentinel Prime", exact=True)).to_be_visible()

    # Back with unsaved changes asks first, from the app bar and from the back gesture.
    discard = page.get_by_role("dialog", name="Discard changes?")
    edit_url = page.url
    bar.get_by_role("button", name="Back", exact=True).click()
    expect(discard).to_be_visible()
    discard.get_by_role("button", name="Keep editing", exact=True).click()
    expect(discard).to_have_count(0)
    page.wait_for_timeout(300)
    assert page.url == edit_url, page.url
    page.go_back()
    expect(discard).to_be_visible()
    discard.get_by_role("button", name="Keep editing", exact=True).click()
    expect(discard).to_have_count(0)
    page.wait_for_timeout(300)
    assert page.url == edit_url, page.url
    expect(name).to_have_value("Sentinel Prime")

    # The provider picker is a sheet; Anthropic clamps the temperature to 1.
    page.get_by_role("button", name=re.compile(r"^AI provider")).click()
    picker = page.get_by_role("dialog", name="AI provider")
    expect(picker).to_be_visible()
    shots_light_and_dark(page, "task-12-manage-provider")
    expect(picker.get_by_role("radio", name="OpenRouter", exact=True)).to_have_attribute(
        "aria-checked", "true")
    picker.get_by_role("radio", name="Anthropic", exact=True).click()
    expect(picker).to_have_count(0)
    expect(page.get_by_role("button", name=re.compile(r"^AI provider"))).to_contain_text(
        "Anthropic")
    expect(page.get_by_text("1.0", exact=True)).to_be_visible()
    page.get_by_label("Temperature", exact=True).fill("0.7")
    expect(page.get_by_text("0.7", exact=True)).to_be_visible()
    # On then quickly off ends off, whenever the room's members finish loading.
    triage.click()
    triage.click()
    page.wait_for_timeout(1000)
    expect(triage).to_have_attribute("aria-checked", "false")
    triage.click()
    expect(triage).to_have_attribute("aria-checked", "true")
    expect(triage).to_contain_text("1 person can call it")
    page.get_by_role("button", name=re.compile(r"^Model")).evaluate(
        "(e) => e.scrollIntoView({ block: 'start' })")
    shots_light_and_dark(page, "task-12-manage-model")

    # Save: the provider change is confirmed first, then one PUT with the edited agent.
    save.click()
    confirm = page.get_by_role("dialog", name="Switch to Anthropic?")
    expect(confirm).to_be_visible()
    confirm.get_by_role("button", name="Switch and save", exact=True).click()
    page.wait_for_url("**/agents-manage/")
    assert [w[0] for w in writes] == ["PUT"], writes
    method, path, body = writes[0]
    assert path == "/agents/sentinel", path
    assert body["name"] == "Sentinel Prime" and body["provider"] == "anthropic", body
    assert body["temperature"] == 0.7, body["temperature"]
    assert set(body["rooms"]) == {room_id, triage_id}, body["rooms"]
    assert all(p["share_with_provider"] == "anthropic" for p in body["rooms"].values()), body
    assert body["rooms"][triage_id]["allowed_senders"] == [alice["user_id"]], body["rooms"]
    expect(page.get_by_role("button", name=re.compile(r"^Sentinel Prime AI\b"))).to_contain_text(
        "2 rooms")

    # Discard: an edit left with back and "Discard" sends nothing.
    page.get_by_role("button", name=re.compile(r"^Sentinel Prime AI\b")).click()
    page.wait_for_url("**/agents-manage/sentinel/")
    page.get_by_label("Description", exact=True).fill("Something else")
    page.go_back()
    expect(discard).to_be_visible()
    discard.get_by_role("button", name="Discard", exact=True).click()
    page.wait_for_url("**/agents-manage/")
    assert len(writes) == 1, writes

    # A new agent: plain-language errors next to the fields, and no request.
    bar.get_by_role("button", name="New agent", exact=True).click()
    page.wait_for_url("**/agents-manage/new/")
    expect(bar.get_by_role("heading", name="New agent", exact=True)).to_be_visible()
    new_id = page.get_by_label("Agent ID", exact=True)
    new_id.fill("manage")
    new_id.blur()
    expect(page.get_by_text("This ID is reserved. Pick another one.")).to_be_visible()
    new_id.fill("bad id!")
    new_id.blur()
    expect(page.get_by_text("Use lowercase letters, numbers, - or _", exact=False)).to_be_visible()
    save.click()
    expect(page.get_by_role("alert")).to_contain_text("Some fields need a look")
    expect(page.get_by_text("This can’t be empty.").first).to_be_visible()
    shots_light_and_dark(page, "task-12-manage-new")
    bar.get_by_role("button", name="Back", exact=True).click()
    discard.get_by_role("button", name="Discard", exact=True).click()
    page.wait_for_url("**/agents-manage/")
    assert len(writes) == 1, writes

    # Delete, after a confirmation.
    page.get_by_role("button", name=re.compile(r"^Sentinel Prime AI\b")).click()
    page.wait_for_url("**/agents-manage/sentinel/")
    page.get_by_role("button", name="Delete agent", exact=True).click()
    sure = page.get_by_role("dialog", name="Delete Sentinel Prime?")
    expect(sure).to_be_visible()
    page.evaluate("""() => {
        window.__sawNotFound = false;
        new MutationObserver(() => {
            if (document.body.innerText.includes("This agent doesn’t exist anymore.")) {
                window.__sawNotFound = true;
            }
        }).observe(document.body, { childList: true, subtree: true, characterData: true });
    }""")
    sure.get_by_role("button", name="Delete", exact=True).click()
    page.wait_for_url("**/agents-manage/")
    assert not page.evaluate("window.__sawNotFound"), "the editor flashed 'not found'"
    assert writes[-1][:2] == ("DELETE", "/agents/sentinel"), writes
    expect(page.get_by_text("No agents yet", exact=False)).to_be_visible()
    bar.get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url("**/agents/")
    page.context.close()
    print("Agent manager: list, editor, provider sheet, slider, rooms, save PUT, discard "
          "question, inline errors and delete verified.", flush=True)


def pending_invite(inviter, invitee, alias_name, name, reason=None):
    """`inviter`'s room `name`, created once (createRoom is rate-limited) and found by its alias
    later, with a fresh invite for `invitee`, who leaves and forgets it first if a past run
    joined it."""
    alias = f"#{alias_name}:" + inviter["user_id"].split(":", 1)[1]
    try:
        room_id = api("/directory/room/" + quote(alias, safe=""))["room_id"]
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        room_id = api("/createRoom", inviter["access_token"], {
            "name": name, "preset": "private_chat", "room_alias_name": alias_name,
        })["room_id"]
    room = quote(room_id, safe="")
    joined = api("/joined_rooms", invitee["access_token"])["joined_rooms"]
    if room_id in joined:
        api(f"/rooms/{room}/leave", invitee["access_token"], {}, method="POST")
        api(f"/rooms/{room}/forget", invitee["access_token"], {}, method="POST")
    invite = {"user_id": invitee["user_id"]}
    if reason:
        invite["reason"] = reason
    api(f"/rooms/{room}/invite", inviter["access_token"], invite, method="POST")
    return room_id


def set_ignored(user, ignored):
    """Replaces `user`'s ignore list (the scenario restores it after "Ignore sender")."""
    api(f"/user/{quote(user['user_id'], safe='')}/account_data/m.ignored_user_list",
        user["access_token"], {"ignored_users": {uid: {} for uid in ignored}}, method="PUT")


def shared_room(owner, member, alias_name, name):
    """`owner`'s room `name` with `member` in it, created once and found by its alias later."""
    alias = f"#{alias_name}:" + owner["user_id"].split(":", 1)[1]
    try:
        room_id = api("/directory/room/" + quote(alias, safe=""))["room_id"]
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        room_id = api("/createRoom", owner["access_token"], {
            "name": name, "preset": "private_chat", "invite": [member["user_id"]],
            "room_alias_name": alias_name,
        })["room_id"]
    api("/join/" + quote(room_id, safe=""), member["access_token"], {})
    return room_id


def activity_tab(browser):
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    token = alice["access_token"]
    room_id = release_room(alice, bob)
    room = quote(room_id, safe="")
    mark_all_read(token)
    reject_invites(token)
    # Bob invites Alice to two rooms of his: she accepts one and declines the other.
    pending_invite(bob, alice, "phone-smoke-launch", "launch")
    pending_invite(bob, alice, "phone-smoke-offsite", "offsite")
    # A third invite whose reason trips main's bad-words check: likely spam.
    set_ignored(alice, [])
    pending_invite(bob, alice, "phone-smoke-deals", "deals", reason="torture deals inside")
    display = api(f"/profile/{quote(alice['user_id'], safe='')}/displayname", token).get(
        "displayname") or user
    bob_name = api(f"/profile/{quote(bob['user_id'], safe='')}/displayname", token).get(
        "displayname") or other
    mentions = {"user_ids": [alice["user_id"]]}
    # A mention in the room, and one inside a thread.
    mention_text = f"can you cover the on-call shift {stamp}?"
    mention_id = api(f"/rooms/{room}/send/m.room.message/{stamp}-activity-mention",
                     bob["access_token"], {
                         "msgtype": "m.text", "body": f"{display}: {mention_text}",
                         "m.mentions": mentions,
                     }, method="PUT")["event_id"]
    root_id = api(f"/rooms/{room}/send/m.room.message/{stamp}-activity-root", bob["access_token"],
                  {"msgtype": "m.text", "body": f"rollout plan {stamp}"}, method="PUT")["event_id"]
    thread_text = f"checklist is in the thread {stamp}"
    api(f"/rooms/{room}/send/m.room.message/{stamp}-activity-thread", bob["access_token"], {
        "msgtype": "m.text", "body": f"{display}: {thread_text}", "m.mentions": mentions,
        "m.relates_to": {"rel_type": "m.thread", "event_id": root_id, "is_falling_back": True,
                         "m.in_reply_to": {"event_id": root_id}},
    }, method="PUT")

    page = new_page(browser, PHONE)
    login(page, user, password)
    nav = page.get_by_role("navigation", name="Primary")
    bar = page.get_by_role("banner")
    dot = nav.locator("[data-activity-dot]")
    expect(dot).to_be_visible(timeout=60000)
    nav.get_by_role("link", name=re.compile("^Activity")).click()
    page.wait_for_url("**/inbox/")
    expect(bar.get_by_role("heading", name="Activity", exact=True)).to_be_visible()
    # The phone screen, not the desktop panel; no FAB on Activity.
    expect(page.locator("[data-desktop-activity]")).to_have_count(0)
    expect(page.get_by_role("button", name="New conversation", exact=True)).to_have_count(0)
    chips = page.get_by_role("group", name="Filter activity")
    chip = {name: chips.get_by_role("button", name=re.compile("^" + name))
            for name in ("All", "Mentions", "Invites")}
    expect(chip["All"]).to_have_attribute("aria-pressed", "true")

    mention_row = page.get_by_role("button", name=re.compile(re.escape(mention_text)))
    thread_row = page.get_by_role("button", name=re.compile(re.escape(thread_text)))
    launch = page.get_by_role("article", name=re.compile(r"^launch\b"))
    offsite = page.get_by_role("article", name=re.compile(r"^offsite\b"))
    # All: invites and unread mentions together under "Needs you".
    expect(mention_row).to_be_visible(timeout=30000)
    expect(thread_row).to_be_visible()
    expect(mention_row).to_contain_text(bob_name)
    expect(mention_row).to_contain_text("Mention in release")
    expect(thread_row).to_contain_text("Thread in release")
    expect(mention_row.locator("[data-unread]")).to_be_visible()
    expect(launch).to_be_visible()
    expect(offsite).to_be_visible()
    expect(page.get_by_role("heading", name="Needs you", exact=True)).to_be_visible()
    shots_light_and_dark(page, "task-13-all")

    chip["Mentions"].click()
    expect(chip["Mentions"]).to_have_attribute("aria-pressed", "true")
    expect(mention_row).to_be_visible()
    expect(launch).to_have_count(0)
    shots_light_and_dark(page, "task-13-mentions")

    # A thread mention opens the phone thread screen; back returns to Activity, same chip.
    thread_row.click()
    page.wait_for_url(re.compile("/thread/" + re.escape(quote(root_id, safe="")) + "/$"),
                      timeout=30000)
    expect(nav).to_have_count(0)
    page.go_back()
    page.wait_for_url("**/inbox/")
    expect(chip["Mentions"]).to_have_attribute("aria-pressed", "true")
    # A mention opens its event in the room.
    mention_row.click()
    page.wait_for_url(re.compile("/" + re.escape(quote(mention_id, safe="")) + "/?$"),
                      timeout=30000)
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible(timeout=30000)
    bar.get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url("**/inbox/")

    chip["Invites"].click()
    expect(mention_row).to_have_count(0)
    expect(launch.get_by_role("button", name="Accept", exact=True)).to_be_visible()
    expect(launch.get_by_role("button", name="Decline", exact=True)).to_be_visible()
    expect(launch).to_contain_text(bob_name)
    shots_light_and_dark(page, "task-13-invites")

    # Declining asks first, in the row; Cancel keeps the invite.
    offsite.get_by_role("button", name="Decline", exact=True).click()
    confirm = offsite.get_by_role("group", name=re.compile("^Decline"))
    expect(confirm).to_be_visible()
    confirm.get_by_role("button", name="Cancel", exact=True).click()
    expect(confirm).to_have_count(0)
    expect(offsite).to_be_visible()
    offsite.get_by_role("button", name="Decline", exact=True).click()
    confirm.get_by_role("button", name="Decline", exact=True).click()
    # The row says what happened, then leaves.
    expect(offsite.get_by_role("status")).to_have_text("Invite declined", timeout=30000)
    expect(offsite).to_have_count(0, timeout=30000)
    # Likely spam waits behind one collapsed row; "Ignore sender" asks first, then ignores
    # Bob and declines (restored right after, since every scenario needs Bob).
    deals = page.get_by_role("article", name=re.compile(r"^deals\b"))
    spam_row = page.get_by_role("button", name=re.compile(r"^Possible spam \(1\)"))
    expect(spam_row).to_have_attribute("aria-expanded", "false")
    expect(deals).to_have_count(0)
    spam_row.click()
    expect(deals).to_be_visible()
    expect(deals.get_by_role("button", name="Decline", exact=True)).to_be_visible()
    try:
        deals.get_by_role("button", name="Ignore sender", exact=True).click()
        ignore = deals.get_by_role("group", name=re.compile("^Ignore"))
        ignore.get_by_role("button", name="Ignore", exact=True).click()
        expect(deals).to_have_count(0, timeout=30000)
        expect(spam_row).to_have_count(0)
        ignored = api(f"/user/{quote(alice['user_id'], safe='')}/account_data/"
                      "m.ignored_user_list", token)["ignored_users"]
        assert bob["user_id"] in ignored, ignored
    finally:
        set_ignored(alice, [])
    # Accepting joins at once.
    launch.get_by_role("button", name="Accept", exact=True).click()
    expect(launch.get_by_role("status")).to_contain_text("You joined launch", timeout=30000)
    expect(launch.get_by_role("button", name="Open", exact=True)).to_be_visible()
    expect(launch).to_have_count(0, timeout=30000)
    expect(page.get_by_text("No invites", exact=True)).to_be_visible()
    shots_light_and_dark(page, "task-13-empty")

    # A new mention lights the dot again; "Mark all as read" clears it, as on desktop.
    api(f"/rooms/{room}/send/m.room.message/{stamp}-activity-again", bob["access_token"], {
        "msgtype": "m.text", "body": f"{display}: one more thing {stamp}", "m.mentions": mentions,
    }, method="PUT")
    chip["All"].click()
    expect(page.get_by_role("button", name=re.compile(f"one more thing {stamp}"))).to_be_visible(
        timeout=30000)
    expect(dot).to_be_visible(timeout=30000)
    page.get_by_role("button", name="Mark all as read", exact=True).click()
    expect(dot).to_have_count(0, timeout=30000)
    expect(page.get_by_role("button", name="Mark all as read", exact=True)).to_have_count(0)

    # The accepted room is now in Rooms.
    nav.get_by_role("link", name=re.compile("^Rooms")).click()
    page.wait_for_url("**/home/")
    find_room_row(page, "launch")
    page.context.close()

    # "Mark all as read" clears whole rooms, threads the client never loaded included: a fresh
    # session whose first sync does not reach back to Bob's thread mention.
    busy_id = shared_room(alice, bob, "phone-smoke-activity", "activity")
    busy = quote(busy_id, safe="")
    busy_root = api(f"/rooms/{busy}/send/m.room.message/{stamp}-busy-root", bob["access_token"],
                    {"msgtype": "m.text", "body": f"weekly sync {stamp}"}, method="PUT")["event_id"]
    api(f"/rooms/{busy}/send/m.room.message/{stamp}-busy-thread", bob["access_token"], {
        "msgtype": "m.text", "body": f"{display}: notes are in {stamp}", "m.mentions": mentions,
        "m.relates_to": {"rel_type": "m.thread", "event_id": busy_root, "is_falling_back": True,
                         "m.in_reply_to": {"event_id": busy_root}},
    }, method="PUT")
    for index in range(12):
        api(f"/rooms/{busy}/send/m.room.message/{stamp}-busy-{index}", bob["access_token"],
            {"msgtype": "m.text", "body": f"status {index}"}, method="PUT")
    fresh = new_page(browser, PHONE)
    login(fresh, user, password)
    fresh_nav = fresh.get_by_role("navigation", name="Primary")
    expect(fresh_nav.locator("[data-activity-dot]")).to_be_visible(timeout=60000)
    fresh_nav.get_by_role("link", name=re.compile("^Activity")).click()
    fresh.wait_for_url("**/inbox/")
    expect(fresh.get_by_role("button", name=re.compile(f"notes are in {stamp}"))).to_be_visible(
        timeout=30000)
    fresh.get_by_role("button", name="Mark all as read", exact=True).click()
    expect(fresh_nav.locator("[data-activity-dot]")).to_have_count(0, timeout=30000)
    fresh.context.close()

    # Desktop: the same list, which stays while a mention is read beside it. Old URLs work.
    read_id = api(f"/rooms/{room}/send/m.room.message/{stamp}-activity-desktop",
                  bob["access_token"], {
                      "msgtype": "m.text", "body": f"{display}: beside the list {stamp}",
                      "m.mentions": mentions,
                  }, method="PUT")["event_id"]
    pending_invite(bob, alice, "phone-smoke-venue", "venue")
    desktop = new_page(browser, DESKTOP)
    login(desktop, user, password)
    desktop.goto(web + "/inbox/")
    desktop.wait_for_url("**/inbox/notifications/")
    panel = desktop.get_by_role("region", name="Activity", exact=True)
    expect(panel.get_by_role("heading", name="Needs you", exact=True)).to_be_visible(timeout=30000)
    filters = panel.get_by_role("group", name="Filter activity")
    assert [re.sub(r"[\s\d+]+$", "", text) for text in
            filters.get_by_role("button").all_inner_texts()] == ["All", "Mentions", "Invites"]
    row = panel.get_by_role("button", name=re.compile(f"beside the list {stamp}"))
    expect(row).to_be_visible(timeout=30000)
    # The arrows walk the rows and Enter opens the focused one.
    row.focus()
    desktop.keyboard.press("ArrowUp")
    expect(row).not_to_be_focused()
    desktop.keyboard.press("ArrowDown")
    expect(row).to_be_focused()
    desktop.keyboard.press("Enter")
    desktop.wait_for_url(re.compile("/inbox/notifications/.*" + re.escape(quote(read_id, safe=""))))
    expect(row).to_have_attribute("aria-current", "true")
    expect(desktop.get_by_text(f"beside the list {stamp}")).to_have_count(2, timeout=30000)
    expect(desktop.locator("[data-editable-name=RoomInput]")).to_be_visible(timeout=30000)
    # An invite is read, and answered, in the same place.
    desktop.goto(web + "/inbox/invites/")
    venue = panel.get_by_role("article", name=re.compile(r"^venue\b"))
    venue.locator("[data-activity-row]").click(timeout=30000)
    expect(desktop.get_by_role("heading", name="venue", exact=True)).to_be_visible()
    venue.get_by_role("button", name="Accept", exact=True).click()
    expect(desktop.locator("[data-editable-name=RoomInput]")).to_be_visible(timeout=30000)
    expect(panel).to_be_visible()
    desktop.context.close()
    print("Activity: filters, mention and thread rows, invites answered in place, empty state, "
          "mark all as read and the tab dot; on desktop, reading beside the list.", flush=True)


# folds' desktop overlay, dialog, modal and menu classes (stable hashes from folds' build).
# Desktop chrome found by structure, not by folds' hashed class names: a dialog or menu that is
# not one of our bottom sheets, or anything visible portaled beside the app that is not a sheet
# (folds' Overlay, PopOut and Modal all portal to the body or #portalContainer).
DESKTOP_CHROME_JS = """() => {
  const sheet = (el) => !!el.closest('[data-phone-sheet]');
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const roles = [...document.querySelectorAll(
    '[role=dialog], [role=alertdialog], [role=menu], [aria-modal=true]')]
    .filter((el) => !sheet(el));
  const layers = [...document.body.children,
                  ...(document.getElementById('portalContainer')?.children ?? [])]
    .filter((el) => !['root', 'portalContainer'].includes(el.id))
    .filter((el) => !['SCRIPT', 'STYLE', 'LINK', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName))
    .filter((el) => !el.matches('[data-phone-sheet]') && visible(el));
  return [...roles, ...layers].map((el) => el.outerHTML.slice(0, 120));
}"""


# A phone screen shows its own app bar (`TopAppBar` or `LargeHeader`), not a desktop Cinny page.
PHONE_APP_BAR_JS = """() => [...document.querySelectorAll('#root header[data-chrome]')]
  .some((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })"""


def assert_no_desktop_chrome(page):
    """The screen is native: it has a phone app bar, and nothing on it is a centered folds
    Modal or Dialog, a PopOut or hover menu, or any other layer that is not a bottom sheet."""
    stray = page.evaluate(DESKTOP_CHROME_JS)
    assert not stray, stray
    assert page.evaluate(PHONE_APP_BAR_JS), f"no phone app bar on {page.url}"


def assert_native_settings(page):
    """No desktop chrome, native select or draggable textarea on a phone settings screen."""
    assert_no_desktop_chrome(page)
    expect(page.locator("select")).to_have_count(0)
    resizes = page.locator("textarea").evaluate_all(
        "(areas) => areas.map((a) => getComputedStyle(a).resize)")
    assert set(resizes) <= {"none"}, resizes


def open_settings(page):
    page.get_by_role("banner").get_by_role(
        "button", name="Profile and settings", exact=True).click(timeout=60000)
    page.wait_for_url("**/settings/")
    expect(page.get_by_role("banner").get_by_role("heading", name="Settings", exact=True)
           ).to_be_visible()


def assert_touch_stays_inside(target):
    """The circle a touch draws is placed by, and cut to, the element that was touched."""
    held = target.evaluate("""host => {
      const { left, top } = host.getBoundingClientRect();
      host.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, button: 0, clientX: left + 20, clientY: top + 20 }));
      const circle = host.lastElementChild;
      return [circle.getAttribute('aria-hidden'), circle.offsetParent === host,
        getComputedStyle(host).overflow];
    }""")
    assert held == ["true", True, "hidden"], held


def settings_row(page, title):
    return page.get_by_role("button", name=re.compile("^" + re.escape(title)))


def back(page):
    page.get_by_role("banner").get_by_role("button", name="Back", exact=True).click()


def settings_flow(browser):
    """Profile and settings on the phone: the list, each section, a skipped session verified
    from Devices & security, other devices renamed and signed out, and sign out."""
    (alice_user, alice_password), (user, password) = users
    bob = api_login(user, password)

    # A desktop session sets up secure messaging; it is the "other device" later on.
    known = {d["device_id"] for d in api("/devices", bob["access_token"])["devices"]}
    first = new_page(browser, DESKTOP)
    login(first, user, password)
    recovery_key = set_up_secure_messaging(first, password)
    first_device = next(d["device_id"] for d in api("/devices", bob["access_token"])["devices"]
                        if d["device_id"] not in known)

    page = new_page(browser, PHONE)
    login(page, user, password)
    page.wait_for_url("**/verify/", timeout=60000)
    page.get_by_role("button", name="Skip for now", exact=True).click()
    page.get_by_role("dialog", name="Skip verification?").get_by_role(
        "button", name="Skip", exact=True).click()
    page.wait_for_url("**/home/")
    home_index = history_index(page)

    # The list: header with the address, then the rows; no Agents without the Gateway.
    open_settings(page)
    expect(page.get_by_text(bob["user_id"], exact=True)).to_be_visible()
    for title in ("Account", "Notifications", "Appearance", "Devices & security", "About",
                  "Sign out"):
        expect(settings_row(page, title)).to_be_visible()
    expect(settings_row(page, "Agents")).to_have_count(0)
    expect(settings_row(page, "Devices & security")).to_contain_text("isn’t verified")
    assert_native_settings(page)
    shots_light_and_dark(page, "task-14-list")

    # Devices & security: this session is not verified and offers Verify; no red slabs.
    settings_row(page, "Devices & security").click()
    page.wait_for_url("**/settings/devices/")
    expect(page.get_by_text("Not verified", exact=True)).to_be_visible(timeout=30000)
    verify = page.get_by_role("button", name="Verify", exact=True)
    verify.click(trial=True)  # wait for the screen to finish sliding before measuring
    assert verify.bounding_box()["height"] >= 40, verify.bounding_box()
    # The 40 dp pill answers taps across a 48 dp band: probe 23.5 px above and below its center,
    # once the push slide has stopped.
    wait_settled(verify)
    hits = verify.evaluate("""(button) => {
      const r = button.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      return [y - 23.5, y + 23.5].map((py) => button.contains(document.elementFromPoint(x, py)));
    }""")
    assert hits == [True, True], hits
    expect(page.get_by_text("Verify with your recovery key", exact=False)).to_have_count(0)
    expect(page.get_by_text("Unverified", exact=True)).to_have_count(0)
    assert_native_settings(page)
    sessions = page.get_by_role("region", name="Other devices")
    expect(sessions.get_by_role("button")).not_to_have_count(0, timeout=30000)
    shots_light_and_dark(page, "task-14-devices-unverified")

    # Secret storage holds a key, so the Recovery key row leads to verifying with it.
    recovery_row = page.get_by_role("button", name=re.compile("^Recovery key"))
    expect(recovery_row).to_contain_text("Use it to verify this device")

    # Verify opens "Protect this device"; the recovery key brings back Devices & security.
    verify.click()
    page.wait_for_url("**/verify/")
    page.get_by_role("button", name="Use recovery key", exact=True).click()
    page.get_by_role("textbox", name="Recovery key").fill(recovery_key)
    page.get_by_role("button", name="Continue", exact=True).click()
    page.wait_for_url("**/settings/devices/", timeout=60000)
    expect(page.get_by_text("Verified", exact=True).first).to_be_visible(timeout=30000)
    expect(page.get_by_role("button", name="Verify", exact=True)).to_have_count(0)
    # Nothing left to do with the key on a verified device: a calm, non-tappable row.
    expect(recovery_row).to_have_count(0)
    expect(page.get_by_text("Set up. Keep it somewhere safe.", exact=True)).to_be_visible()
    shots_light_and_dark(page, "task-14-devices-verified")

    # The desktop session: renamed, then signed out after the password question.
    desktop_name = f"Smoke desktop {stamp}"
    row = sessions.get_by_role("button", name=re.compile(re.escape(first_device)))
    row.click()
    page.get_by_role("dialog").get_by_role("button", name="Rename", exact=True).click()
    rename = page.get_by_role("dialog", name="Rename device")
    rename.get_by_role("textbox", name="Device name").fill(desktop_name)
    rename.get_by_role("button", name="Save", exact=True).click()
    expect(rename).to_have_count(0)
    row = sessions.get_by_role("button", name=re.compile(re.escape(desktop_name)))
    expect(row).to_be_visible(timeout=30000)
    row.click()
    page.get_by_role("dialog", name=desktop_name).get_by_role(
        "button", name="Sign out", exact=True).click()
    confirm = page.get_by_role("dialog", name=f"Sign out of {desktop_name}?")
    confirm.get_by_role("button", name="Sign out", exact=True).click()
    ask = page.get_by_role("dialog", name="Confirm it’s you")
    ask.get_by_role("textbox", name="Password").fill("not the password")
    ask.get_by_role("button", name="Continue", exact=True).click()
    expect(ask.get_by_text("That password isn’t right", exact=False)).to_be_visible(timeout=30000)
    assert_native_settings(page)
    ask.get_by_role("textbox", name="Password").fill(password)
    ask.get_by_role("button", name="Continue", exact=True).click()
    expect(ask).to_have_count(0, timeout=30000)
    expect(row).to_have_count(0, timeout=30000)
    first.context.close()

    back(page)
    page.wait_for_url("**/settings/")
    expect(settings_row(page, "Devices & security")).to_contain_text("is verified")

    # Account: the display name is edited in a sheet; the address is shown.
    settings_row(page, "Account").click()
    page.wait_for_url("**/settings/account/")
    expect(page.get_by_text(bob["user_id"], exact=True).first).to_be_visible()
    name_row = settings_row(page, "Display name")
    old_name = api(f"/profile/{quote(bob['user_id'], safe='')}/displayname",
                   bob["access_token"]).get("displayname") or user
    expect(name_row).to_contain_text(old_name)
    assert_native_settings(page)
    shots_light_and_dark(page, "task-14-account")
    name_row.click()
    edit = page.get_by_role("dialog", name="Display name")
    field = edit.get_by_role("textbox", name="Display name")
    assert_keyboard_leaves(page, field, edit.get_by_role("button", name="Save", exact=True))
    field.fill("   ")
    edit.get_by_role("button", name="Save", exact=True).click()
    expect(edit.get_by_text("Enter a name", exact=False)).to_be_visible()
    field.fill(f"Bob {stamp}")
    edit.get_by_role("button", name="Save", exact=True).click()
    expect(edit).to_have_count(0, timeout=30000)
    expect(name_row).to_contain_text(f"Bob {stamp}", timeout=30000)
    api(f"/profile/{quote(bob['user_id'], safe='')}/displayname", bob["access_token"],
        {"displayname": old_name}, method="PUT")
    page.get_by_role("button", name="Change photo", exact=True).click()
    photo = page.get_by_role("dialog", name="Profile photo")
    expect(photo.get_by_role("button", name="Choose a photo", exact=True)).to_be_visible()
    page.go_back()  # the back gesture closes the sheet, not the screen
    expect(photo).to_have_count(0)
    page.wait_for_url("**/settings/account/")
    back(page)
    page.wait_for_url("**/settings/")

    # Notifications: switches and pickers, and a keyword added then removed.
    settings_row(page, "Notifications").click()
    page.wait_for_url("**/settings/notifications/")
    sound = page.get_by_role("switch", name=re.compile("^Notification sound"))
    before = sound.get_attribute("aria-checked")
    sound.click()
    expect(sound).not_to_have_attribute("aria-checked", before)
    sound.click()
    expect(sound).to_have_attribute("aria-checked", before)
    rooms = settings_row(page, "Rooms")
    expect(rooms).to_be_visible(timeout=30000)
    rooms.click()
    picker = page.get_by_role("dialog", name="Rooms")
    expect(picker.get_by_role("radio")).to_have_count(3)
    picker.get_by_role("radio", name="Off", exact=True).click()
    expect(picker).to_have_count(0)
    expect(rooms).to_contain_text("Off", timeout=30000)
    rooms.click()
    page.get_by_role("dialog", name="Rooms").get_by_role(
        "radio", name="Notify with sound", exact=True).click()
    expect(rooms).to_contain_text("Notify with sound", timeout=30000)
    keyword = f"deploy{stamp}"
    settings_row(page, "Add keyword").click()
    add = page.get_by_role("dialog", name="Add keyword")
    add.get_by_role("textbox", name="Keyword").fill(keyword)
    add.get_by_role("button", name="Add", exact=True).click()
    keyword_row = settings_row(page, f"“{keyword}”")
    expect(keyword_row).to_be_visible(timeout=30000)
    assert_native_settings(page)
    shots_light_and_dark(page, "task-14-notifications")
    keyword_row.click()
    page.get_by_role("dialog", name=f"“{keyword}”").get_by_role(
        "button", name="Remove keyword", exact=True).click()
    expect(keyword_row).to_have_count(0, timeout=30000)
    back(page)
    page.wait_for_url("**/settings/")

    # Appearance: the theme is a radio sheet; Dark applies at once, System puts it back.
    settings_row(page, "Appearance").click()
    page.wait_for_url("**/settings/appearance/")
    theme = settings_row(page, "Theme")
    expect(theme).to_contain_text("System default")
    theme.click()
    themes = page.get_by_role("dialog", name="Theme")
    expect(themes.get_by_role("radio", name="System default", exact=True)).to_have_attribute(
        "aria-checked", "true")
    assert_native_settings(page)
    shots_light_and_dark(page, "task-14-appearance")
    themes.get_by_role("radio", name="Dark", exact=True).click()
    expect(theme).to_contain_text("Dark")
    expect(page.locator("body")).to_have_class(re.compile(r"(^| )dark-theme( |$)"))
    theme.click()
    page.get_by_role("dialog", name="Theme").get_by_role(
        "radio", name="System default", exact=True).click()
    expect(theme).to_contain_text("System default")
    back(page)
    page.wait_for_url("**/settings/")

    # About: version and licenses, no desktop links.
    settings_row(page, "About").click()
    page.wait_for_url("**/settings/about/")
    expect(page.get_by_text(re.compile(r"^Version "))).to_be_visible()
    expect(settings_row(page, "Cinny")).to_contain_text("AGPL-3.0")
    expect(page.locator("[data-phone-settings] a")).to_have_count(0)
    assert_native_settings(page)
    shots_light_and_dark(page, "task-14-about")
    back(page)
    page.wait_for_url("**/settings/")

    # Back twice: the list, then the conversation list it came from.
    settings_row(page, "Devices & security").click()
    page.wait_for_url("**/settings/devices/")
    page.go_back()
    page.wait_for_url("**/settings/")
    page.go_back()
    page.wait_for_url("**/home/")
    assert history_index(page) == home_index, "settings leave no back entries behind"

    # Sign out asks first; Cancel keeps the session, Sign out ends it.
    open_settings(page)
    settings_row(page, "Sign out").click()
    leave = page.get_by_role("dialog", name="Sign out?")
    expect(leave).to_be_visible()
    assert_native_settings(page)
    shots_light_and_dark(page, "task-14-sign-out")
    leave.get_by_role("button", name="Cancel", exact=True).click()
    expect(leave).to_have_count(0)
    settings_row(page, "Sign out").click()
    page.get_by_role("dialog", name="Sign out?").get_by_role(
        "button", name="Sign out", exact=True).click()
    page.wait_for_url("**/login/**", timeout=60000)
    page.context.close()

    # The server's administrators get Agents, which opens the Agent Manager.
    def gateway(route):
        path = route.request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0]
        if path in ("/agents", "/directory/agents"):
            route.fulfill(json=[])
        else:
            route.fulfill(status=404, body="")

    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    admin = new_page(browser, PHONE, client_config=config)
    admin.context.route("**/rimpo-gateway/**", gateway)
    login(admin, alice_user, alice_password)
    open_settings(admin)
    agents = settings_row(admin, "Agents")
    expect(agents).to_be_visible(timeout=30000)
    agents.click()
    admin.wait_for_url("**/agents-manage/")
    back(admin)
    admin.wait_for_url("**/settings/")
    admin.context.close()
    print("Settings: list, account, notifications, appearance, devices & security with "
          "verification, device rename and sign out, about, sign out and Agents verified.",
          flush=True)


def assert_touch_target(page, locator, size=48):
    """The control answers taps across a `size` px square around its center (pseudo-element
    hit areas included), as the 48 dp touch target rule asks."""
    box = locator.bounding_box()
    cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    reach = size / 2 - 1
    for dx, dy in ((0, -reach), (0, reach), (-reach, 0), (reach, 0)):
        hit = locator.evaluate(
            "(el, [x, y]) => el.contains(document.elementFromPoint(x, y))", [cx + dx, cy + dy])
        assert hit, f"{locator} misses a tap at {dx:+.0f},{dy:+.0f} from its center"


def search_flow(browser):
    """Search from the pill: recent searches, results by room with the match highlighted, a
    result opening its message in the room, and back through room → search → the tab."""
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    room_id = release_room(alice, bob)
    # Server-side search only covers unencrypted rooms; "release" is one.
    state = api(f"/rooms/{quote(room_id, safe='')}/state", alice["access_token"])
    assert not any(e["type"] == "m.room.encryption" for e in state), "release is encrypted"
    marker = f"search{stamp}"
    event_id = api(
        f"/rooms/{quote(room_id, safe='')}/send/m.room.message/{stamp}-search",
        bob["access_token"], {"msgtype": "m.text", "body": f"hello phone {marker}"},
        method="PUT")["event_id"]

    page = new_page(browser, PHONE)
    login(page, user, password)
    bar = page.get_by_role("banner")
    home_index = history_index(page)
    field = bar.get_by_role("searchbox", name="Search messages", exact=True)

    def open_search():
        bar.get_by_role("button", name="Search messages and people", exact=True).click(
            timeout=60000)
        page.wait_for_url(re.compile(r"/home/search/"))
        expect(field).to_be_focused()

    def back_to(pattern):
        bar.get_by_role("button", name="Back", exact=True).click()
        page.wait_for_url(re.compile(pattern))

    open_search()
    expect(page.get_by_role("navigation", name="Primary")).to_have_count(0)
    assert_no_desktop_chrome(page)
    shot(page, "task-15-search-empty.png")

    field.fill("hello phone")
    assert_touch_target(page, bar.get_by_role("button", name="Clear search", exact=True))
    field.press("Enter")
    group = page.get_by_role("region", name="release", exact=True)
    row = group.get_by_role("button").filter(has_text=marker)
    expect(row).to_be_visible(timeout=30000)
    assert "term=hello" in page.url, page.url
    assert history_index(page) == home_index + 1, "a search replaces its own entry"
    marks = row.locator("mark")
    expect(marks.first).to_be_visible()
    assert {m.lower() for m in marks.all_inner_texts()} >= {"hello", "phone"}, \
        marks.all_inner_texts()
    plain = row.get_by_text(marker)
    assert marks.first.evaluate("(el) => getComputedStyle(el).color") != plain.evaluate(
        "(el) => getComputedStyle(el).color"), "the match is not highlighted"
    assert_no_desktop_chrome(page)
    shot(page, "task-15-search-results.png")
    page.emulate_media(color_scheme="dark")
    shot(page, "task-15-search-results-dark.png")
    page.emulate_media(color_scheme="light")

    # The result opens its message in the room, in view.
    row.click()
    page.wait_for_url(re.compile(re.escape(quote(event_id, safe=""))))
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible(timeout=30000)
    expect(page.locator(f'[data-message-id="{event_id}"]')).to_be_in_viewport(timeout=30000)

    # "Search in room" opens Search narrowed to the room, shown as a chip that widens it again.
    room_url = page.url
    bar.get_by_role("button", name="More options", exact=True).click()
    page.get_by_role("dialog", name="release").get_by_role(
        "button", name="Search in room", exact=True).click()
    page.wait_for_url(re.compile(r"/search/\?rooms="))
    expect(field).to_be_focused()
    scope = page.get_by_role("button", name="In release, search everywhere instead", exact=True)
    expect(scope).to_be_visible()
    assert_touch_target(page, scope)
    field.fill("hello phone")
    field.press("Enter")
    expect(row).to_be_visible(timeout=30000)
    expect(page.locator("section[aria-labelledby]")).to_have_count(1)
    scope.click()
    expect(scope).to_have_count(0)
    assert "rooms=" not in page.url, page.url
    back_to(re.escape(room_url) + "$")

    # Back returns to the search with its query and results, then to the tab.
    back_to(r"/home/search/")
    expect(field).to_have_value("hello phone")
    expect(row).to_be_visible(timeout=30000)
    back_to(r"/home/$")
    assert history_index(page) == home_index

    # The query is a recent search: tapping it runs it again.
    open_search()
    recent = page.get_by_role("list", name="Recent searches")
    expect(recent.get_by_role("button").first).to_have_text("hello phone")
    recent.get_by_role("button", name="hello phone", exact=True).click()
    expect(row).to_be_visible(timeout=30000)
    expect(field).to_have_value("hello phone")
    shot(page, "task-15-search-recent-rerun.png")
    back_to(r"/home/$")

    # Recent searches can be cleared.
    open_search()
    shot(page, "task-15-search-recent.png")
    clear_recent = page.get_by_role("button", name="Clear recent searches", exact=True)
    assert_touch_target(page, clear_recent)
    clear_recent.click()
    expect(recent).to_have_count(0)
    back_to(r"/home/$")

    # Back from search returns to the tab it was opened from.
    page.get_by_role("navigation", name="Primary").get_by_role(
        "link", name=re.compile("^Direct")).click()
    page.wait_for_url("**/direct/")
    open_search()
    back_to(r"/direct/$")

    # A cold link to Search has nothing below it: back goes to Rooms.
    page.goto(web + "/home/search/")
    expect(field).to_be_focused(timeout=60000)
    back_to(r"/home/$")
    page.context.close()
    print("Search: pill, focus, results by room with highlight, open in room, search in room, "
          "back with results, recent searches (re-run, clear), back to the tab and cold link "
          "verified.", flush=True)


# A 1 x 1 PNG, the sticker of the seeded pack.
STICKER_PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d4948445200000001000000010806000000"
    "1f15c4890000000d49444154789c6360f8cfc0f01f0005000201e2263d"
    "a70000000049454e44ae426082")


def upload_png(token, data):
    request = urllib.request.Request(
        hs + "/_matrix/media/v3/upload?filename=sticker.png", data=data, method="POST",
        headers={"Content-Type": "image/png", "Authorization": "Bearer " + token})
    with urllib.request.urlopen(request) as response:
        return json.load(response)["content_uri"]


SETTLED_JS = """(el) => new Promise((resolve) => {
  // Resolves once the element's box has held still for 5 frames (transitions included).
  let last = '';
  let same = 0;
  const tick = () => {
    const r = el.getBoundingClientRect();
    const key = [r.x, r.y, r.width, r.height].join();
    same = key === last ? same + 1 : 0;
    last = key;
    if (same >= 5) resolve(true);
    else requestAnimationFrame(tick);
  };
  tick();
})"""


def wait_settled(locator):
    """Waits until a slide or push transition has stopped moving the element."""
    locator.evaluate(SETTLED_JS)


def room_by_alias(owner, alias_name, payload):
    """The room with this alias on the test server, created by `owner` if it doesn't exist."""
    server = owner["user_id"].split(":", 1)[1]
    alias = f"#{alias_name}:{server}"
    try:
        return api("/directory/room/" + quote(alias, safe=""))["room_id"]
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        return api("/createRoom", owner["access_token"],
                   {**payload, "room_alias_name": alias_name})["room_id"]


def leave_and_forget(user, room_id):
    if room_id in api("/joined_rooms", user["access_token"])["joined_rooms"]:
        api(f"/rooms/{quote(room_id, safe='')}/leave", user["access_token"], {}, method="POST")
    try:
        api(f"/rooms/{quote(room_id, safe='')}/forget", user["access_token"], {}, method="POST")
    except urllib.error.HTTPError:
        pass  # never joined


def poll_api(check, what, timeout=30):
    """Polls `check` (an API read) until it returns true."""
    deadline = time.time() + timeout
    while not check():
        assert time.time() < deadline, what
        time.sleep(0.5)


def lobby_space(alice, bob):
    """Alice's space "Smoke space" with one child, Bob's public room "lobby-room", that Alice
    has not joined (she leaves and forgets it if a past run joined it)."""
    server = alice["user_id"].split(":", 1)[1]
    space_id = room_by_alias(alice, "phone-smoke-space", {
        "name": "Smoke space", "preset": "private_chat",
        "creation_content": {"type": "m.space"},
    })
    room_id = room_by_alias(bob, "phone-smoke-lobby-room", {
        "name": "lobby-room", "preset": "public_chat",
    })
    api(f"/rooms/{quote(space_id, safe='')}/state/m.space.child/{quote(room_id, safe='')}",
        alice["access_token"], {"via": [server]}, method="PUT")
    leave_and_forget(alice, room_id)
    return space_id, room_id


def explore_flow(browser):
    """Explore on the phone: public rooms as rows, the filters, the search and an empty result.
    The directory's answer is a fixture, so the scenario leaves nothing public on the server."""
    user, password = users[0]
    rooms = [
        {"room_id": "!news:example.org", "name": "Company news", "num_joined_members": 128,
         "topic": "Announcements", "canonical_alias": "#news:example.org"},
        {"room_id": "!open:example.org", "name": "Open community", "num_joined_members": 64,
         "canonical_alias": "#open:example.org", "room_type": "m.space"},
    ]

    def directory(route):
        wanted = (route.request.post_data_json or {}).get("filter") or {}
        term = (wanted.get("generic_search_term") or "").lower()
        types = wanted.get("room_types")
        route.fulfill(json={"chunk": [
            {"world_readable": False, "guest_can_join": False, **room} for room in rooms
            if term in room["name"].lower() and (types is None or room.get("room_type") in types)
        ]})

    page = new_page(browser, PHONE)
    page.context.route("**/publicRooms?*", directory)
    login(page, user, password)
    server_name = api_login(user, password)["user_id"].split(":", 1)[1]
    page.goto(web + "/explore/" + quote(server_name, safe="") + "/")
    news = page.get_by_role("button", name=re.compile("Company news"))
    space = page.get_by_role("button", name=re.compile("Open community"))
    expect(news).to_contain_text("128 members", timeout=60000)
    expect(space).to_be_visible()
    assert_no_desktop_chrome(page)

    chips = page.get_by_role("group", name="Filter public rooms")
    chips.get_by_role("button", name="Spaces", exact=True).click()
    expect(news).to_have_count(0)
    expect(space).to_be_visible()
    chips.get_by_role("button", name="All", exact=True).click()

    field = page.get_by_role("searchbox", name="Search public rooms")
    field.fill("news")
    expect(space).to_have_count(0)
    expect(news).to_be_visible()
    field.fill("nothing like this")
    expect(page.get_by_text("No rooms found", exact=True)).to_be_visible()
    page.context.close()
    print("Explore: rows, filters, search and empty result verified.", flush=True)


def native_screens(browser):
    """Every screen the phone reaches is native: the New sheet's screens, the join preview, the
    spaces screen and lobby, a member's profile, room settings, invite, pinned messages and
    stickers. Each has no desktop chrome, and back returns where it came from. The writes go through to the server: a room is created, renamed and
    given a topic, Bob is invited, a room is joined from its preview, and a sticker is sent."""
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    # Bob's rows and sheets are found by his localpart. direct_and_people renames him, and a
    # local homeserver keeps that name between runs.
    api(f"/profile/{quote(bob['user_id'], safe='')}/displayname", bob["access_token"],
        {"displayname": bob["user_id"].split(":", 1)[0][1:]}, method="PUT")
    room_id = release_room(alice, bob)
    room = quote(room_id, safe="")
    server = alice["user_id"].split(":", 1)[1]
    space_id, lobby_room_id = lobby_space(alice, bob)
    join_room_id = room_by_alias(bob, "phone-smoke-join-room", {
        "name": "join-room", "preset": "public_chat",
    })
    leave_and_forget(alice, join_room_id)
    room_name = f"Smoke room {stamp}"
    # A sticker pack in the room, so the emoji sheet has a Stickers tab with something in it.
    mxc = upload_png(alice["access_token"], STICKER_PNG)
    api(f"/rooms/{room}/state/im.ponies.room_emotes/smoke", alice["access_token"], {
        "pack": {"display_name": "Smoke pack", "usage": ["sticker"]},
        "images": {"smoke": {"url": mxc, "body": "smoke sticker", "usage": ["sticker"]}},
    }, method="PUT")
    api(f"/rooms/{room}/send/m.room.message/{stamp}-native", bob["access_token"],
        {"msgtype": "m.text", "body": f"native check {stamp}"}, method="PUT")

    page = new_page(browser, PHONE)
    login(page, user, password)
    bar = page.get_by_role("banner")
    home_index = history_index(page)

    def back_to(pattern, index=None):
        bar.get_by_role("button", name="Back", exact=True).click()
        page.wait_for_url(re.compile(pattern))
        if index is not None:
            page.wait_for_function("!(window.history.state && window.history.state.rimpoLayer)")
            assert history_index(page) == index, (history_index(page), index)

    def screen(title):
        heading = bar.get_by_role("heading", name=title, exact=True)
        expect(heading).to_be_visible(timeout=30000)
        wait_settled(heading)  # the push transition settles before anything is measured
        assert_no_desktop_chrome(page)

    def new_sheet(action):
        page.get_by_role("button", name="New conversation", exact=True).click(timeout=60000)
        sheet = page.get_by_role("dialog", name="New conversation")
        expect(sheet).to_be_visible()
        assert_no_desktop_chrome(page)
        def option(name):
            # "New message" carries a hint after its label.
            return sheet.get_by_role("button", name=re.compile("^" + re.escape(name) + "($| Find)"))
        for name in ("New message", "Create room", "Join a room", "Join or create a space"):
            expect(option(name)).to_be_visible()
        option(action).click()
        expect(sheet).to_have_count(0)

    # New message: a people search; back returns to Rooms with no entry left behind.
    new_sheet("New message")
    page.wait_for_url("**/direct/create/")
    expect(page.get_by_role("searchbox", name="Name or address")).to_be_focused(timeout=30000)
    assert_no_desktop_chrome(page)
    shot(page, "task-20-new-message.png")
    back_to(r"/home/$", home_index)

    # Create room: name, topic, who can join (a picker sheet), and the create button.
    new_sheet("Create room")
    page.wait_for_url("**/home/create/")
    screen("Create room")
    expect(page.get_by_role("textbox", name="Name", exact=True)).to_be_visible()
    page.get_by_role("button", name=re.compile("^Who can join")).click()
    access = page.get_by_role("dialog", name="Who can join")
    expect(access.get_by_role("radio", name=re.compile("^Invited people"))).to_be_visible()
    assert_no_desktop_chrome(page)
    page.go_back()
    expect(access).to_have_count(0)
    create = page.get_by_role("button", name="Create room", exact=True)
    assert_touch_target(page, create)
    shot(page, "task-20-new-room.png")
    page.get_by_role("textbox", name="Name", exact=True).fill(room_name)
    assert_keyboard_leaves(page, page.get_by_role("textbox", name=re.compile("^Topic")), create,
                           "phone-create-room-keyboard.png")
    # With a space open in Conversations the room goes into it; this flow checks a room in no
    # space (the space case is checked with the spaces).
    space_row = page.get_by_role("button", name=re.compile("^Space"))
    if space_row.count():
        space_row.click()
        page.get_by_role("dialog", name="Space").get_by_role(
            "radio", name=re.compile("^No space")).click()
        expect(space_row).to_contain_text("No space")
    create.click()
    # The new room opens in the form's place.
    page.wait_for_url(lambda url: re.search(r"/home/![^/]+/?$", unquote(url)) is not None,
                      timeout=60000)
    new_room_id = re.search(r"/home/(![^/]+)/?$", unquote(page.url)).group(1)
    new_room = quote(new_room_id, safe="")
    assert api(f"/rooms/{new_room}/state/m.room.name/", alice["access_token"])["name"] == \
        room_name
    expect(bar.get_by_role("heading", name=room_name, exact=True)).to_be_visible(timeout=30000)
    new_room_url = page.url

    # The room intro's Invite opens the native invite sheet; Bob is invited for real.
    intro = page.locator("[data-phone-intro]")
    intro.get_by_role("button", name="Invite people", exact=True).click()
    invite = page.get_by_role("dialog", name=f"Invite to {room_name}")
    expect(invite).to_be_visible()
    assert_no_desktop_chrome(page)
    invite.get_by_role("textbox", name="Name or address", exact=True).fill(bob["user_id"])
    invite.get_by_role("button", name="Invite", exact=True).click()
    expect(invite.get_by_role("status")).to_have_text(f"Invited {bob['user_id']}.",
                                                      timeout=30000)
    poll_api(lambda: api(f"/rooms/{new_room}/state/m.room.member/{quote(bob['user_id'])}",
                         alice["access_token"])["membership"] == "invite",
             "Bob was not invited")
    invite.get_by_role("button", name="Done", exact=True).click()
    expect(invite).to_have_count(0)
    assert page.url == new_room_url, page.url

    # Room settings: the name and topic are saved to the room's state.
    bar.get_by_role("button", name="More options", exact=True).click()
    page.get_by_role("dialog", name=room_name).get_by_role(
        "button", name="Room info", exact=True).click()
    page.wait_for_url("**/info/")
    screen("Room info")
    page.get_by_role("button", name=re.compile("^Room settings")).click()
    page.wait_for_url("**/settings/")
    screen("Room settings")
    page.get_by_role("button", name=re.compile("^Topic")).click()
    topic_sheet = page.get_by_role("dialog", name="Topic")
    topic_sheet.get_by_role("textbox").fill(f"Smoke topic {stamp}")
    assert_keyboard_leaves(page, topic_sheet.get_by_role("textbox"),
                           topic_sheet.get_by_role("button", name="Save", exact=True))
    topic_sheet.get_by_role("button", name="Save", exact=True).click()
    expect(topic_sheet).to_have_count(0, timeout=30000)
    expect(page.get_by_text(f"Smoke topic {stamp}", exact=True)).to_be_visible()
    poll_api(lambda: api(f"/rooms/{new_room}/state/m.room.topic/", alice["access_token"])
             .get("topic") == f"Smoke topic {stamp}", "the topic was not saved")
    renamed = f"{room_name} renamed"
    page.get_by_role("button", name=re.compile("^Name")).click()
    name_sheet = page.get_by_role("dialog", name="Name")
    name_sheet.get_by_role("textbox").fill(renamed)
    name_sheet.get_by_role("button", name="Save", exact=True).click()
    expect(name_sheet).to_have_count(0, timeout=30000)
    poll_api(lambda: api(f"/rooms/{new_room}/state/m.room.name/", alice["access_token"])
             .get("name") == renamed, "the name was not saved")
    page.go_back()
    page.wait_for_url("**/info/")
    page.go_back()
    page.wait_for_url(new_room_url)
    page.go_back()
    page.wait_for_url(re.compile(r"/home/$"))
    page.wait_for_function("!(window.history.state && window.history.state.rimpoLayer)")
    assert history_index(page) == home_index, (history_index(page), home_index)

    # Join a room by address: a room the account hasn't joined opens a native preview.
    new_sheet("Join a room")
    join = page.get_by_role("dialog", name="Join a room")
    join.get_by_role("textbox").fill(f"#phone-smoke-join-room:{server}")
    join.get_by_role("button", name="Join", exact=True).click()
    expect(join).to_have_count(0)
    screen("join-room")
    join_button = page.get_by_role("button", name="Join room", exact=True)
    expect(join_button).to_be_visible()
    shot(page, "task-20-join-preview.png")
    join_button.click()
    # Joined, the room opens in the preview's place.
    expect(page.locator("[contenteditable=true]")).to_be_visible(timeout=30000)
    poll_api(lambda: join_room_id in api("/joined_rooms", alice["access_token"])["joined_rooms"],
             "the preview did not join the room")
    page.go_back()
    page.wait_for_url(re.compile(r"/home/$"))
    page.wait_for_function("!(window.history.state && window.history.state.rimpoLayer)")
    assert history_index(page) == home_index, (history_index(page), home_index)

    # Join or create a space: the spaces screen, a new space form, and the space's lobby.
    new_sheet("Join or create a space")
    page.wait_for_url("**/spaces/")
    screen("Spaces")
    spaces_index = history_index(page)
    page.get_by_role("button", name="Create space", exact=True).click()
    page.wait_for_url(re.compile(r"/create/?$"))
    screen("Create space")
    back_to(r"/spaces/$", spaces_index)
    page.get_by_role("button", name="Join a space by address", exact=True).click()
    by_address = page.get_by_role("dialog", name="Join a space by address")
    expect(by_address).to_be_visible()
    assert_no_desktop_chrome(page)
    page.go_back()
    expect(by_address).to_have_count(0)
    page.get_by_role("button", name=re.compile("^Smoke space")).click()
    page.wait_for_url(re.compile(r"/lobby/?$"))
    screen("Smoke space")
    lobby_row = page.get_by_role("listitem").filter(has_text="lobby-room")
    expect(lobby_row).to_be_visible(timeout=30000)
    join_lobby_room = lobby_row.get_by_role("button", name="Join lobby-room", exact=True)
    assert_touch_target(page, join_lobby_room)
    shot(page, "task-20-lobby.png")
    join_lobby_room.click()
    expect(lobby_row.get_by_role("button", name="Open lobby-room", exact=True)).to_be_visible(
        timeout=30000)
    back_to(r"/spaces/$", spaces_index)
    back_to(r"/home/$", home_index)

    # A member's profile from the room: a bottom sheet; back closes it and stays in the room.
    find_room_row(page).click()
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible(timeout=30000)
    room_url = page.url
    room_index = history_index(page)
    message = page.get_by_text(f"native check {stamp}", exact=True)
    expect(message).to_be_visible(timeout=30000)
    page.locator(f'button[data-user-id="{bob["user_id"]}"]').first.click()
    profile = page.get_by_role("dialog", name=re.compile("^bob"))
    expect(profile).to_be_visible()
    expect(profile.get_by_text(bob["user_id"], exact=True)).to_be_visible()
    expect(profile.get_by_role("button", name="Message", exact=True)).to_be_visible()
    assert_no_desktop_chrome(page)
    shot(page, "task-20-profile.png")
    page.go_back()
    expect(profile).to_have_count(0)
    assert page.url == room_url, page.url

    # Stickers: the emoji sheet has a Stickers tab; a sticker is sent and the sheet closes.
    composer = page.locator("[data-phone-composer]")
    composer.get_by_role("button", name="Emoji", exact=True).click()
    emoji_sheet = page.get_by_role("dialog", name="Emoji")
    stickers_tab = emoji_sheet.get_by_role("tab", name="Stickers", exact=True)
    expect(stickers_tab).to_be_visible()
    wait_settled(stickers_tab)  # the slide-up settles
    assert_touch_target(page, stickers_tab)
    stickers_tab.click()
    expect(stickers_tab).to_have_attribute("aria-selected", "true")
    assert_no_desktop_chrome(page)
    shot(page, "task-20-stickers.png")
    emoji_sheet.get_by_role("button", name="smoke sticker emoji", exact=True).click()
    expect(emoji_sheet).to_have_count(0)
    deadline = time.time() + 30
    while True:
        events = api(f"/rooms/{room}/messages?dir=b&limit=10", alice["access_token"])["chunk"]
        if any(e["type"] == "m.sticker" and e["content"].get("url") == mxc for e in events):
            break
        assert time.time() < deadline, "the sticker was not sent"
        time.sleep(0.5)

    # Room info -> Settings (a pushed screen), Invite and Pinned (sheets); back returns to
    # Room info each time, then to the room.
    bar.get_by_role("button", name="More options", exact=True).click()
    page.get_by_role("dialog", name="release").get_by_role(
        "button", name="Room info", exact=True).click()
    page.wait_for_url("**/info/")
    screen("Room info")
    info_url = page.url
    info_index = history_index(page)
    page.get_by_role("button", name=re.compile("^Room settings")).click()
    page.wait_for_url("**/settings/")
    screen("Room settings")
    # Rows show their value; the ones the account may change open a sheet.
    for row in ("Name", "Topic", "Who can join", "Message history", "Encryption"):
        expect(page.get_by_text(row, exact=True)).to_be_visible()
    page.get_by_role("button", name=re.compile("^Message history")).click()
    history = page.get_by_role("dialog", name="Message history")
    expect(history.get_by_role("radio").first).to_be_visible()
    assert_no_desktop_chrome(page)
    page.go_back()
    expect(history).to_have_count(0)
    shot(page, "task-20-room-settings.png")
    back_to(re.escape(info_url) + "$", info_index)

    page.get_by_role("button", name="Invite", exact=True).click()
    invite = page.get_by_role("dialog", name="Invite to release")
    expect(invite.get_by_role("textbox", name="Name or address", exact=True)).to_be_visible()
    assert_no_desktop_chrome(page)
    shot(page, "task-20-invite.png")
    page.go_back()
    expect(invite).to_have_count(0)
    assert page.url == info_url, page.url

    page.get_by_role("button", name=re.compile(r"^\d+ pinned messages?$")).click()
    pinned = page.get_by_role("dialog", name="Pinned messages")
    expect(pinned).to_be_visible()
    assert_no_desktop_chrome(page)
    page.go_back()
    expect(pinned).to_have_count(0)
    assert page.url == info_url, page.url

    # A member row opens the same profile sheet.
    page.get_by_role("region", name="People").get_by_role(
        "button", name=re.compile("^bob")).click()
    expect(profile).to_be_visible()
    assert_no_desktop_chrome(page)
    page.go_back()
    expect(profile).to_have_count(0)

    back_to(re.escape(room_url) + "$", room_index)
    page.context.close()
    api(f"/rooms/{room}/state/im.ponies.room_emotes/smoke", alice["access_token"], {},
        method="PUT")
    # Bob declines the invite; Alice leaves the room she made.
    api(f"/rooms/{new_room}/leave", bob["access_token"], {}, method="POST")
    leave_and_forget(alice, new_room_id)
    leave_and_forget(alice, join_room_id)
    print("Native screens: new message, new room created, intro "
          "invite sent, name and topic saved, join preview joined, spaces, new space, lobby "
          "with join, profile sheet, sticker sent, room settings, invite and pinned verified.",
          flush=True)


# Records every animation that starts on a phone screen page or on the copy of the screen it
# replaces, with its duration and its first and last transforms.
RECORD_SCREEN_MOTION = """
window.__screenMotion = [];
document.addEventListener('animationstart', (event) => {
  const target = event.target;
  if (!target.matches('[data-phone-screen-page], [data-phone-screen-ghost]')) return;
  const frames = target.getAnimations()
    .map((animation) => animation.effect.getKeyframes())
    .find((keyframes) => keyframes.some((frame) => frame.transform)) || [];
  window.__screenMotion.push({
    layer: target.hasAttribute('data-phone-screen-ghost') ? 'ghost' : 'page',
    duration: getComputedStyle(target).animationDuration,
    from: (frames[0] || {}).transform || '',
    to: (frames[frames.length - 1] || {}).transform || '',
  });
}, true);
"""

# Every :hover selector left in the page's style sheets that matches an element right now.
MATCHING_HOVER_RULES = """() => {
  const found = [];
  const visit = (rules) => {
    for (const rule of rules) {
      if (rule.selectorText && rule.selectorText.includes(':hover')) {
        try {
          if (document.querySelector(rule.selectorText)) found.push(rule.selectorText);
        } catch (error) { /* a selector this browser does not support */ }
      }
      if (rule.cssRules) visit(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) {
    try { visit(sheet.cssRules); } catch (error) { /* cross-origin */ }
  }
  return found;
}"""


def translate_x(value, amount):
    """Whether a keyframe transform moves along x by `amount` ("100%", "-30%"). The production
    CSS minifier may write translateX(n) as translate(n)."""
    return re.fullmatch(r"translate(X)?\(\s*" + re.escape(amount) + r"\s*\)", value) is not None


def screen_motion(page, count):
    page.wait_for_function("(n) => window.__screenMotion.length >= n", arg=count, timeout=10000)
    page.wait_for_timeout(100)
    return page.evaluate("window.__screenMotion.splice(0)")


# Every link in the phone's navigation chrome, with the text decoration of the link and of each
# of its descendants (the tab labels).
NAV_LINK_DECORATIONS = """() => {
  // The color a plain web link gets on this page.
  const probe = document.body.appendChild(document.createElement('a'));
  probe.href = '#';
  const linkColor = getComputedStyle(probe).color;
  probe.remove();
  return [...document.querySelectorAll('[data-chrome] a')].flatMap((link) =>
    [link, ...link.querySelectorAll('*')].map((el) => ({
      text: link.textContent.trim(),
      current: link.getAttribute('aria-current'),
      line: getComputedStyle(el).textDecorationLine,
      linkColored: getComputedStyle(el).color === linkColor,
    })));
}"""


def assert_nav_not_link_styled(page, where):
    """No phone navigation looks like a web link, active or not, hovered, tapped or visited."""
    decorations = page.evaluate(NAV_LINK_DECORATIONS)
    assert any(d["current"] == "page" for d in decorations), (where, decorations)
    assert any(d["current"] != "page" for d in decorations), (where, decorations)
    styled = [d for d in decorations if d["line"] != "none" or d["linkColored"]]
    assert not styled, (where, styled)


def language_choice(browser):
    """Settings, Appearance: a language of one's own, kept through a reload and a sign-out."""
    user, password = users[1]
    folder = os.path.join(os.path.dirname(__file__), "..", "public", "locales")
    names = {lng: json.load(open(os.path.join(folder, lng + ".json"), encoding="utf-8"))
             for lng in ("de", "ja")}

    def in_language(page, lng):
        page.wait_for_function("lng => document.documentElement.lang === lng", arg=lng)

    page = new_page(browser, DESKTOP)
    login(page, user, password)
    in_language(page, "en")
    page.get_by_role("button", name="Settings", exact=True).click()
    page.get_by_role("button", name="Appearance", exact=True).click()
    page.get_by_role("button", name="Language: System default", exact=True).click()
    page.get_by_text("Deutsch", exact=True).click()
    in_language(page, "de")
    german = names["de"]["Phone"]["settings"]
    expect(page.get_by_role("button", name=german["appearance"], exact=True)).to_be_visible()
    page.reload()
    in_language(page, "de")
    page.get_by_role("button", name=names["de"]["Desktop"]["nav"]["settings"], exact=True
                     ).click(timeout=60000)
    page.get_by_role("button", name=german["sign_out"], exact=True).click()
    page.get_by_role("button", name=german["sign_out"], exact=True).last.click()
    page.wait_for_url("**/login/**", timeout=60000)
    in_language(page, "de")
    expect(page.get_by_role("button", name=names["de"]["Auth"]["choose"]["login"], exact=True)
           ).to_be_visible(timeout=30000)
    page.context.close()

    page = new_page(browser, PHONE)
    login(page, user, password)
    # An account that already uses encryption is first asked to confirm this device.
    skip = page.get_by_role("button", name="Skip for now", exact=True)
    page.wait_for_timeout(3000)
    expect(skip.or_(page.get_by_role("navigation", name="Primary")).first
           ).to_be_visible(timeout=60000)
    if skip.count():
        skip.click()
        page.get_by_role("dialog", name="Skip verification?").get_by_role(
            "button", name="Skip", exact=True).click()
    open_settings(page)
    settings_row(page, "Appearance").click()
    assert_touch_stays_inside(settings_row(page, "Language"))
    assert_touch_stays_inside(page.get_by_role("switch").first)
    settings_row(page, "Language").click()
    assert_touch_stays_inside(page.get_by_role("radio", name="日本語", exact=True))
    page.get_by_role("radio", name="日本語", exact=True).click()
    in_language(page, "ja")
    page.reload()
    in_language(page, "ja")
    japanese = names["ja"]
    settings_row(page, japanese["Common"]["language"]).click(timeout=60000)
    page.get_by_role("radio", name=japanese["Phone"]["settings"]["theme_system"], exact=True
                     ).click()
    in_language(page, "en")
    expect(page.get_by_role("heading", name="Appearance", exact=True)).to_be_visible()
    page.context.close()
    print("Language: picked in Settings, kept on this device, back to the system's", flush=True)


def app_feel(browser):
    """No web tells on a touch phone, and the push transition with its parallax."""
    user, password = users[0]
    alice = api_login(user, password)
    room_id = room_by_alias(alice, "phone-smoke-feel", {"name": "feel", "preset": "private_chat"})
    body = f"feel {stamp}"
    api(f"/rooms/{quote(room_id, safe='')}/send/m.room.message/{uuid.uuid4().hex}",
        alice["access_token"], {"msgtype": "m.text", "body": body}, method="PUT")

    page = new_page(browser, PHONE, touch=True)
    page.add_init_script(RECORD_SCREEN_MOTION)
    login(page, user, password)
    assert page.evaluate("matchMedia('(hover: none)').matches"), "touch emulation"

    # Taps do not flash a highlight.
    highlight = page.evaluate("getComputedStyle(document.body).webkitTapHighlightColor")
    assert css_rgba(highlight)[3] == 0, highlight

    # Tab labels are not link-styled after a tap, on the tab just left or the one now active.
    nav = page.get_by_role("navigation", name="Primary")
    expect(nav).to_be_visible(timeout=60000)
    assert_nav_not_link_styled(page, "chats")
    nav.get_by_role("link", name=re.compile("^Direct")).tap()
    page.wait_for_url("**/direct/")
    assert_nav_not_link_styled(page, "after tapping Direct")
    nav.get_by_role("link", name=re.compile("^Rooms")).tap()
    page.wait_for_url("**/home/")
    assert_nav_not_link_styled(page, "after tapping Rooms")

    row = find_room_row(page, "feel")
    # Chrome and rows are not selectable text; the list does not bounce or glow at its ends.
    header = page.locator("header[data-chrome]").first
    for name, locator in (("header", header), ("row", row)):
        selectable = locator.evaluate("(el) => getComputedStyle(el).userSelect")
        assert selectable == "none", (name, selectable)
    scroller = row.evaluate("""(el) => {
      for (let node = el.parentElement; node; node = node.parentElement) {
        if (['auto', 'scroll'].includes(getComputedStyle(node).overflowY)) {
          return getComputedStyle(node).overscrollBehaviorY;
        }
      }
      return null;
    }""")
    assert scroller == "none", scroller
    # No pinch or double-tap zoom, as in a native app (headless Chromium cannot pinch).
    viewport = page.evaluate("document.querySelector('meta[name=viewport]').content")
    assert "maximum-scale=1" in viewport and "user-scalable=no" in viewport, viewport
    touch = page.evaluate("getComputedStyle(document.body).touchAction")
    assert touch == "pan-x pan-y", touch

    # Push: the room slides in from the right over 250 ms, the list shifts 30% left under it.
    page.evaluate("window.__screenMotion = []")
    row.tap()
    page.wait_for_url(lambda url: "#phone-smoke-feel:" in unquote(url))
    motion = {entry["layer"]: entry for entry in screen_motion(page, 2)}
    assert set(motion) == {"page", "ghost"}, motion
    assert motion["page"]["duration"] == "0.25s", motion
    assert translate_x(motion["page"]["from"], "100%"), motion
    assert motion["ghost"]["duration"] == "0.25s", motion
    assert translate_x(motion["ghost"]["to"], "-30%"), motion
    page.wait_for_function("!document.querySelector('[data-phone-screen-ghost]')")

    # The timeline does not bounce or glow at its ends either.
    timeline = page.locator("[data-phone-screen-page] [data-timeline-scroll]")
    assert timeline.evaluate("(el) => getComputedStyle(el).overscrollBehaviorY") == "none"

    # A finger never selects message text (its sheet copies it); a tap leaves no hover style.
    message = page.locator("[data-message-id]").filter(has_text=body).last
    expect(message).to_be_visible(timeout=30000)
    text = message.get_by_text(body, exact=True)
    assert text.evaluate("(el) => getComputedStyle(el).userSelect") == "none"
    before = message.evaluate("(el) => getComputedStyle(el).backgroundColor")
    text.tap()
    page.wait_for_timeout(300)
    assert message.evaluate("(el) => getComputedStyle(el).backgroundColor") == before
    assert page.evaluate(MATCHING_HOVER_RULES) == [], page.evaluate(MATCHING_HOVER_RULES)

    # Back: the room slides off to the right over the list, which returns from 30% left.
    page.evaluate("window.__screenMotion = []")
    page.go_back()
    page.wait_for_url("**/home/")
    motion = {entry["layer"]: entry for entry in screen_motion(page, 2)}
    assert translate_x(motion["page"]["from"], "-30%"), motion
    assert translate_x(motion["ghost"]["to"], "100%"), motion

    # Reduced motion: no slide and no copy of the list.
    page.emulate_media(reduced_motion="reduce")
    page.evaluate("window.__screenMotion = []")
    find_room_row(page, "feel").tap()
    page.wait_for_url(lambda url: "#phone-smoke-feel:" in unquote(url))
    page.wait_for_timeout(400)
    assert page.evaluate("window.__screenMotion") == [], page.evaluate("window.__screenMotion")
    page.wait_for_function("!document.querySelector('[data-phone-screen-ghost]')")
    animation = page.locator("[data-phone-screen-page]").evaluate(
        "(el) => getComputedStyle(el).animationName")
    assert animation == "none", animation
    page.context.close()

    # A pointer that can hover (a mouse or a stylus) does not underline the tabs either.
    pointer = new_page(browser, PHONE)
    login(pointer, user, password)
    links = pointer.get_by_role("navigation", name="Primary").get_by_role("link")
    expect(links).to_have_count(4, timeout=60000)
    for index in range(4):
        links.nth(index).hover()
        assert_nav_not_link_styled(pointer, f"hovering tab {index}")
    pointer.context.close()
    print("App feel: no link-styled navigation, no tap highlight, chrome and rows unselectable, message text selectable, "
          "no sticky hover, no overscroll, no zoom, 250 ms push with parallax and "
          "back, and no motion under reduced motion.", flush=True)

SYNC_URL = re.compile(r"/_matrix/client/v3/sync(\?|$)")
# The desktop connection strip, which phones replace with a status in the header.
DESKTOP_STRIP = "[data-sync-status]"


def release(held):
    """Lets held requests through (the page may have given up on some already)."""
    for route in held:
        try:
            route.continue_()
        except Exception:  # pylint: disable=broad-except
            pass


def device_feedback(browser):
    """The first device test: the connection shows in the header, avatars never break, and
    unread counts wait for no one. The page runs without a service worker, as the Android
    WebView does, so authenticated media cannot lean on one."""
    user, password = users[0]
    alice = api_login(user, password)
    bob = api_login(*users[1])
    avatar = upload_png(alice["access_token"], STICKER_PNG)
    broken = upload_png(alice["access_token"], STICKER_PNG)
    names = {"ok": f"tile-{stamp}", "broken": f"wreck-{stamp}"}
    spaces = {}
    for key, mxc in (("ok", avatar), ("broken", broken)):
        spaces[key] = api("/createRoom", alice["access_token"], {
            "name": names[key], "preset": "private_chat", "creation_content": {"type": "m.space"},
            "initial_state": [{"type": "m.room.avatar", "state_key": "", "content": {"url": mxc}}],
        })["room_id"]
    rooms = {}
    for kind in ("count", "mention", "quiet"):
        room_id = api("/createRoom", alice["access_token"], {
            "name": f"{kind}-{stamp}", "preset": "private_chat", "invite": [bob["user_id"]],
        })["room_id"]
        api("/join/" + quote(room_id, safe=""), bob["access_token"], {})
        api(f"/rooms/{quote(spaces['ok'], safe='')}/state/m.space.child/{quote(room_id, safe='')}",
            alice["access_token"], {"via": [alice["user_id"].split(":", 1)[1]]}, method="PUT")
        rooms[kind] = room_id
    # Alice is signed out while Bob writes.
    api("/logout", alice["access_token"], {}, method="POST")

    def send(kind, content):
        api(f"/rooms/{quote(rooms[kind], safe='')}/send/m.room.message/{uuid.uuid4().hex}",
            bob["access_token"], content, method="PUT")

    for index in range(3):
        send("count", {"msgtype": "m.text", "body": f"waiting {index}"})
    send("mention", {"msgtype": "m.text", "body": f"{user}: are you there?",
                     "m.mentions": {"user_ids": [alice["user_id"]]}})
    # An agent's report is a notice, which the server does not count: the room is still unread.
    send("quiet", {"msgtype": "m.notice", "body": "daily summary"})

    page = new_page(browser, PHONE, service_workers="block")
    broken_id = broken.rsplit("/", 1)[1]
    page.context.route(re.compile(r"/_matrix/client/v1/media/[^?]*/" + re.escape(broken_id)),
                       lambda route: route.fulfill(status=404, json={"errcode": "M_NOT_FOUND"}))
    login(page, user, password)
    assert page.evaluate("navigator.serviceWorker.controller") is None, "no service worker"
    bar = page.get_by_role("banner")
    bar.get_by_role("button", name=re.compile("switch space", re.I)).click(timeout=60000)
    switcher = page.get_by_role("dialog", name="Your spaces")
    switcher.get_by_role("button", name=re.compile("^" + names["ok"])).click()
    expect(switcher).to_have_count(0)

    # Unread counts and the mention badge are there without opening anything.
    def badge(kind):
        row = page.get_by_role("button", name=re.compile(f"^{kind}-{stamp}"))
        expect(row).to_be_visible(timeout=30000)
        return row.get_by_label(re.compile("unread", re.I))

    expect(badge("count")).to_have_attribute("aria-label", "3 unread", timeout=30000)
    expect(badge("count")).to_have_text("3")
    expect(badge("mention")).to_have_attribute("aria-label", "1 unread, mentions you")
    expect(badge("quiet")).to_have_attribute("aria-label", "Unread")
    expect(badge("quiet")).to_have_text("")
    nav = page.get_by_role("navigation", name="Primary")
    expect(nav.get_by_role("link", name=re.compile(r"^Rooms, \d+ unread"))).to_be_visible()
    shot(page, "task-22-unread.png")

    # Timeline media: an image message renders with the token, with no service worker.
    writer = api_login(user, password)
    picture = upload_png(writer["access_token"], STICKER_PNG)
    api(f"/rooms/{quote(rooms['count'], safe='')}/send/m.room.message/{uuid.uuid4().hex}",
        writer["access_token"], {"msgtype": "m.image", "body": f"pixel-{stamp}.png",
                                 "url": picture, "info": {"mimetype": "image/png", "w": 1,
                                                          "h": 1, "size": len(STICKER_PNG)}},
        method="PUT")
    page.get_by_role("button", name=re.compile(f"^count-{stamp}")).click()
    image = page.locator("[data-message-id] img[alt='pixel-%s.png']" % stamp).last
    expect(image).to_be_attached(timeout=30000)
    page.wait_for_function("(el) => el.complete && el.naturalWidth > 0",
                           arg=image.element_handle(), timeout=30000)
    assert image.get_attribute("src").startswith("blob:"), image.get_attribute("src")
    page.go_back()
    page.wait_for_url("**/home/")

    # The space picture loads with the access token; a picture that fails leaves the initial.
    mark = bar.locator("[data-workspace-mark]")
    expect(mark.locator("img")).to_have_count(1, timeout=30000)
    page.wait_for_function(
        "(el) => el.complete && el.naturalWidth > 0",
        arg=mark.locator("img").element_handle(), timeout=30000)
    bar.get_by_role("button", name=re.compile("switch space", re.I)).click()
    switcher.get_by_role("button", name=re.compile("^" + names["broken"])).click()
    expect(switcher).to_have_count(0)
    expect(mark).to_have_text(re.compile("^w$", re.I), timeout=30000)
    expect(mark.locator("img")).to_have_count(0)
    page.wait_for_timeout(1000)
    broken_images = page.evaluate(
        "[...document.images].filter((img) => img.complete && img.naturalWidth === 0)"
        ".map((img) => img.src)")
    assert broken_images == [], broken_images

    # The status bar takes the header's top color in both themes.
    for scheme in ("light", "dark"):
        page.emulate_media(color_scheme=scheme)
        page.wait_for_function(
            "(dark) => { const m = [...window.__rimpoUiMessages].reverse()"
            ".find((m) => m.type === 'bars'); return m && m.statusLightIcons === dark; }",
            arg=scheme == "dark")
        top = top_color(page.locator("header[data-chrome]").first)
        assert top.upper() == last_bars(page)["statusColor"].upper(), (scheme, top)
    page.emulate_media(color_scheme="light")

    # While /sync is held the header says so, in place of the workspace; no strip on top.
    switch_name = re.compile("switch space", re.I)
    held = []
    page.context.route(SYNC_URL, lambda route: held.append(route))
    page.reload()
    status = bar.get_by_role("status")
    expect(status).to_have_text("Connecting…", timeout=60000)
    expect(page.locator(DESKTOP_STRIP)).to_have_count(0)
    expect(bar.get_by_role("button", name=switch_name)).to_be_visible()
    shot(page, "task-22-connecting.png")
    page.context.unroute(SYNC_URL)
    release(held)
    expect(status).to_have_count(0, timeout=60000)
    expect(bar.get_by_text(names["broken"], exact=True)).to_be_visible()

    # Without a network, it waits for one, then returns to the workspace name.
    page.context.route(SYNC_URL, lambda route: route.abort())
    expect(status).to_have_text("Waiting for network…", timeout=90000)
    expect(page.locator(DESKTOP_STRIP)).to_have_count(0)
    page.context.unroute(SYNC_URL)
    expect(status).to_have_count(0, timeout=90000)
    expect(bar.get_by_text(names["broken"], exact=True)).to_be_visible()
    page.context.close()

    # With a service worker in control (the web), pictures keep their media URLs: no blob fetch.
    web_page = new_page(browser, PHONE)
    login(web_page, user, password)
    web_page.reload()  # the worker claims the page on the first visit; after a reload it controls it
    web_page.wait_for_function("!!navigator.serviceWorker.controller", timeout=60000)
    web_bar = web_page.get_by_role("banner")
    web_bar.get_by_role("button", name=re.compile("switch space", re.I)).click(timeout=60000)
    web_switcher = web_page.get_by_role("dialog", name="Your spaces")
    web_switcher.get_by_role("button", name=re.compile("^" + names["ok"])).click()
    expect(web_switcher).to_have_count(0)
    tile = web_bar.locator("[data-workspace-mark] img")
    expect(tile).to_have_count(1, timeout=30000)
    assert re.match(r"https?://", tile.get_attribute("src")), tile.get_attribute("src")
    web_page.get_by_role("button", name=re.compile(f"^count-{stamp}")).click()
    web_image = web_page.locator("[data-message-id] img[alt='pixel-%s.png']" % stamp).last
    web_page.wait_for_function("(el) => el.complete && el.naturalWidth > 0",
                               arg=web_image.element_handle(timeout=30000), timeout=30000)
    assert re.match(r"https?://", web_image.get_attribute("src")), web_image.get_attribute("src")
    web_page.context.close()

    # Desktop keeps the client's strip.
    desktop = new_page(browser, DESKTOP)
    login(desktop, user, password)
    expect(desktop.get_by_role("navigation", name="Workspace navigation")).to_be_visible(
        timeout=60000)
    held = []
    desktop.context.route(SYNC_URL, lambda route: held.append(route))
    desktop.reload()
    strip = desktop.locator(DESKTOP_STRIP)
    expect(strip).to_be_visible(timeout=60000)
    expect(strip).to_have_text("Connecting…")
    desktop.context.unroute(SYNC_URL)
    release(held)
    desktop.context.close()
    print("Device feedback: connection in the header (phone) and strip (desktop), space "
          "picture with the token and initials when it fails, unread counts, mention and "
          "notice dot on a fresh login, a timeline image without a service worker, and media "
          "URLs kept as they are with one.", flush=True)


def direct_and_people(browser):
    """The Direct tab, the header's Agents button, the people search of New message, and a
    designed empty state on an empty Rooms filter."""
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    token = alice["access_token"]
    server_name = alice["user_id"].split(":", 1)[1]
    bob_name = f"Bob Builder {stamp}"
    api(f"/profile/{quote(bob['user_id'], safe='')}/displayname", bob["access_token"],
        {"displayname": bob_name}, method="PUT")

    # A space with one room, and a direct message with Bob that is in no space.
    space_name = f"Harbor {stamp}"
    space_id = api("/createRoom", token, {
        "name": space_name, "preset": "private_chat", "creation_content": {"type": "m.space"},
    })["room_id"]
    dock_name = f"dock-{stamp}"
    dock_id = api("/createRoom", token, {"name": dock_name, "preset": "private_chat"})["room_id"]
    api(f"/rooms/{quote(space_id, safe='')}/state/m.space.child/{quote(dock_id, safe='')}",
        token, {"via": [server_name]}, method="PUT")
    dm_id = api("/createRoom", bob["access_token"], {
        "preset": "trusted_private_chat", "is_direct": True, "invite": [alice["user_id"]],
    })["room_id"]
    api("/join/" + quote(dm_id, safe=""), token, {})
    try:
        direct = api(f"/user/{quote(alice['user_id'], safe='')}/account_data/m.direct", token)
    except urllib.error.HTTPError:
        direct = {}
    direct.setdefault(bob["user_id"], []).append(dm_id)
    api(f"/user/{quote(alice['user_id'], safe='')}/account_data/m.direct", token, direct,
        method="PUT")
    api(f"/rooms/{quote(dm_id, safe='')}/send/m.room.message/{stamp}-direct",
        bob["access_token"], {"msgtype": "m.text", "body": f"Lunch at noon? {stamp}"}, method="PUT")

    page = new_page(browser, PHONE)
    login(page, user, password)
    nav = page.get_by_role("navigation", name="Primary")
    bar = page.get_by_role("banner")
    expect(nav).to_be_visible(timeout=60000)
    expect(nav.get_by_role("link")).to_have_count(4)
    for index, label in enumerate(("Rooms", "Direct", "Activity", "My day")):
        expect(nav.get_by_role("link").nth(index).get_by_text(label, exact=True)).to_be_visible()

    # Rooms shows the space; its badge counts only that entry's rooms, none of them unread.
    switcher = bar.get_by_role("button", name=re.compile(r"switch space", re.I))
    switcher.click()
    spaces = page.get_by_role("dialog", name="Your spaces")
    spaces.get_by_role("button", name=re.compile("^" + re.escape(space_name))).click()
    expect(spaces).to_have_count(0)
    expect(page.get_by_role("button", name=re.compile("^" + re.escape(dock_name)))).to_be_visible(
        timeout=30000)
    expect(page.get_by_role("button", name=re.compile("^" + re.escape(bob_name)))).to_have_count(0)
    expect(nav.get_by_role("link", name="Rooms", exact=True)).to_be_visible()

    # An empty filter: a designed empty state (icon, title, action), not bare text.
    filters = page.get_by_role("group", name="Filter conversations")
    # Rooms never lists DMs, so only All and Unread filter (no People or Rooms chip). The last
    # chip leads to Activity's mentions.
    expect(filters.get_by_role("button")).to_have_count(3)
    filters.get_by_role("button", name=re.compile("^Mentions")).click()
    page.wait_for_url("**/inbox/")
    expect(page.get_by_role("button", name=re.compile("^Mentions"))).to_have_attribute(
        "aria-pressed", "true")
    page.go_back()
    expect(filters.get_by_role("button", name="All", exact=True)).to_be_visible()
    expect(filters.get_by_role("button", name=re.compile("^Unread"))).to_be_visible()
    filters.get_by_role("button", name="Unread", exact=True).click()
    empty = page.locator("[data-empty-state]:not([data-phone-screen-ghost] *)")
    expect(empty).to_be_visible()
    expect(empty.locator("[data-empty-icon]")).to_be_visible()
    expect(empty.get_by_role("heading", name="You’re all caught up", exact=True)).to_be_visible()
    expect(empty.get_by_role("button", name="Show all rooms", exact=True)).to_be_visible()
    # A plain glyph, not a tinted tile.
    assert empty.locator("[data-empty-icon]").evaluate(
        "(el) => getComputedStyle(el).backgroundColor") == "rgba(0, 0, 0, 0)"
    shots_light_and_dark(page, "task-23-empty-unread")
    empty.get_by_role("button", name="Show all rooms", exact=True).click()
    page.get_by_role("group", name="Filter conversations").get_by_role(
        "button", name="All", exact=True).click()

    # Direct lists the DM outside the selected space, with its unread count on the tab.
    direct_tab = nav.get_by_role("link", name=re.compile("^Direct"))
    expect(direct_tab).to_have_attribute("aria-label", re.compile(r"^Direct, \d+ unread$"),
                                         timeout=30000)
    direct_tab.click()
    page.wait_for_url("**/direct/")
    expect(bar.get_by_role("heading", name="Direct", exact=True)).to_be_visible()
    dm_row = page.get_by_role("button", name=re.compile("^" + re.escape(bob_name))).filter(
        has_text=f"Lunch at noon? {stamp}")
    expect(dm_row).to_be_visible(timeout=30000)
    # The count can follow the row's first paint on a busy runner. The row has a count; its
    # value follows the server's notification count, which a CI run once reported above 1.
    try:
        expect(dm_row.get_by_label(re.compile(r"^\d+ unread"))).to_be_visible(timeout=45000)
    except AssertionError:
        print("Direct row without a count:", dm_row.first.evaluate(
            "(el) => [el.getAttribute('aria-label'), el.innerText]"), flush=True)
        raise
    expect(page.get_by_role("button", name=re.compile("^" + re.escape(dock_name)))).to_have_count(0)
    shots_light_and_dark(page, "task-23-direct")

    # The header's Bot button pushes Agents; back returns to the tab that opened it.
    direct_index = history_index(page)
    bar.get_by_role("button", name="Agents", exact=True).click()
    page.wait_for_url("**/agents/")
    expect(bar.get_by_role("heading", name="Agents", exact=True)).to_be_visible()
    expect(nav).to_have_count(0)
    assert history_index(page) == direct_index + 1, "Agents pushes"
    # Its subtitle opens the same space switcher as Rooms.
    bar.get_by_role("button", name=re.compile(r"switch space", re.I)).click()
    agent_spaces = page.get_by_role("dialog", name="Your spaces")
    expect(agent_spaces.get_by_role("button", name=re.compile("^" + re.escape(space_name)))
           ).to_be_visible()
    page.keyboard.press("Escape")
    expect(agent_spaces).to_have_count(0)
    page.go_back()
    page.wait_for_url("**/direct/")
    expect(nav).to_be_visible()
    nav.get_by_role("link", name=re.compile("^Activity")).click()
    page.wait_for_url("**/inbox/")
    bar.get_by_role("button", name="Agents", exact=True).click()
    page.wait_for_url("**/agents/")
    bar.get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url("**/inbox/")
    nav.get_by_role("link", name=re.compile("^Direct")).click()
    page.wait_for_url("**/direct/")

    # The FAB opens New message with the field focused and a suggestion before typing.
    page.get_by_role("button", name="New message", exact=True).click()
    page.wait_for_url("**/direct/create/")
    field = page.get_by_role("searchbox", name="Name or address")
    expect(field).to_be_focused(timeout=30000)
    encryption = page.get_by_role("switch", name="End-to-end encryption")
    expect(encryption).to_have_attribute("aria-checked", "true")
    suggested = page.get_by_role("region", name="Suggested")
    expect(suggested.get_by_role("button", name=re.compile("^" + re.escape(bob_name)))
           ).to_have_count(1, timeout=30000)
    shots_light_and_dark(page, "task-23-new-message")

    # Part of a name finds the person; nobody found shows its own state.
    field.fill(f"builder {stamp}")
    results = page.get_by_role("region", name="People")
    expect(results.get_by_role("button", name=re.compile("^" + re.escape(bob_name)))
           ).to_have_count(1)
    field.fill(f"nobody-{stamp}")
    expect(page.get_by_role("heading", name="No one found", exact=True)).to_be_visible(
        timeout=30000)
    shots_light_and_dark(page, "task-23-no-one-found")

    # A full address gets a "Message" row on top; it opens the chat that already exists.
    field.fill(bob["user_id"])
    message = results.get_by_role("button", name=re.compile(
        "^" + re.escape(f"Message {bob['user_id']}"))).first
    expect(message).to_be_visible()
    message.click()
    # The most recently active one. On a reused homeserver Alice has one from each earlier
    # run, and renaming Bob touches them all, so any of them counts.
    bob_dms = set(direct[bob["user_id"]])
    page.wait_for_url(lambda url: any("/direct/" + room in unquote(url) for room in bob_dms),
                      timeout=30000)
    expect(page.locator("[contenteditable=true]")).to_be_visible(timeout=30000)
    # The chat replaced New message: back returns to Direct.
    page.go_back()
    page.wait_for_url("**/direct/")

    # A cold link to a direct chat falls back to the Direct root, not to Rooms.
    page.goto(web + "/direct/" + quote(dm_id, safe="") + "/")
    expect(page.locator("[contenteditable=true]")).to_be_visible(timeout=60000)
    bar.get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url("**/direct/")
    expect(bar.get_by_role("heading", name="Direct", exact=True)).to_be_visible()

    # A new person gets a new, encrypted chat. CI registers two users, so this needs a third.
    third = (os.environ.get("MATRIX_TEST_USER_3"), os.environ.get("MATRIX_TEST_PASSWORD_3"))
    if all(third):
        carol = api_login(*third)
        page.get_by_role("button", name="New message", exact=True).click()
        page.wait_for_url("**/direct/create/")
        field = page.get_by_role("searchbox", name="Name or address")
        field.fill(carol["user_id"])
        page.get_by_role("region", name="People").get_by_role("button", name=re.compile(
            "^" + re.escape(f"Message {carol['user_id']}"))).first.click()
        page.wait_for_url(re.compile(r"/direct/(!|%21)"), timeout=60000)
        new_id = unquote(page.url).split("/direct/", 1)[1].strip("/").split("/")[0]
        assert new_id not in bob_dms, "a new chat, not Bob's"
        expect(page.locator("[contenteditable=true]")).to_be_visible(timeout=30000)
        state = api(f"/rooms/{quote(new_id, safe='')}/state/m.room.encryption", token)
        assert state.get("algorithm"), state
        members = api(f"/rooms/{quote(new_id, safe='')}/members", token)["chunk"]
        assert any(m["state_key"] == carol["user_id"]
                   and m["content"].get("membership") == "invite" for m in members), members
        print("New message created an encrypted DM with a third user.", flush=True)
    else:
        print("MATRIX_TEST_USER_3 not set: new DM with a third user skipped.", flush=True)
    page.context.close()
    print("Direct tab (DM outside the space, unread count), Agents from the header with back "
          "to the opening tab and its space switcher, New message (focus, encryption on, "
          "suggestion, name, no results, address), the cold-link back to Direct and the "
          "designed empty state verified.", flush=True)


def back_navigation(browser):
    """System back end to end: a sheet over a pushed room closes first, then the room pops to
    Rooms, and back on the Rooms root leaves the app. A cold link to a room comes back to
    Rooms through the top bar, and the next back still leaves."""
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    room_id = release_room(alice, bob)
    note = f"back check {stamp}"
    api(f"/rooms/{quote(room_id, safe='')}/send/m.room.message/{stamp}-back",
        alice["access_token"], {"msgtype": "m.text", "body": note}, method="PUT")

    page = new_page(browser, PHONE)
    login(page, user, password)
    switch_to_other_rooms(page)  # remembered for the fresh launch below
    # Stands in for whatever was open before the app: Android finishes the activity when the
    # WebView has nothing to go back to, and a browser leaves for the page before.
    launcher = "data:text/html,<title>launcher</title>"
    page.goto(launcher)
    page.goto(web + "/home/")
    bar = page.get_by_role("banner")
    nav = page.get_by_role("navigation", name="Primary")
    expect(nav).to_be_visible(timeout=60000)
    root_index = history_index(page)
    assert root_index == 0, f"a fresh launch lands on Rooms as the first entry, not {root_index}"

    row = find_room_row(page)
    row.click()
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible(timeout=30000)
    room_url = page.url
    assert history_index(page) == root_index + 1, "opening a room pushes one entry"

    sheet = page.get_by_role("dialog", name="Message actions")
    text = page.locator("[data-message-id]").filter(has_text=note).last.get_by_text(
        note, exact=True)
    expect(text).to_be_visible(timeout=30000)
    text.scroll_into_view_if_needed()
    page.wait_for_timeout(500)  # the room settles at the bottom before the press
    long_press(page, text)
    expect(sheet).to_be_visible()

    page.go_back()
    expect(sheet).to_have_count(0)
    assert page.url == room_url, page.url
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible()

    page.go_back()
    page.wait_for_url("**/home/")
    expect(nav).to_be_visible()
    assert history_index(page) == root_index, history_index(page)

    page.go_back()
    page.wait_for_url(launcher)

    # A cold link straight into the room: the top bar's Back replaces it with Rooms.
    page.goto(room_url)
    expect(bar.get_by_role("heading", name="release", exact=True)).to_be_visible(timeout=60000)
    bar.get_by_role("button", name="Back", exact=True).click()
    page.wait_for_url("**/home/")
    expect(nav).to_be_visible()
    page.go_back()
    page.wait_for_url(launcher)
    page.context.close()
    print("Back closes the sheet over the room, pops to Rooms, and leaves the app from the "
          "Rooms root; a cold room link backs out through Rooms.", flush=True)


def system_bar_insets(browser):
    """The top app bar sits right under the status bar, as on a device.

    The Android activity publishes the covered part of each bar as --rimpo-inset-*, and recent
    Android WebViews also report the bars through env(safe-area-inset-*). Counting both pushed
    the bar about 40 dp down on a device; here both are emulated at once.
    """
    user, password = users[0]
    page = new_page(browser, PHONE, touch=True)
    page.context.add_init_script(
        "document.addEventListener('DOMContentLoaded', () => {"
        " const s = document.documentElement.style;"
        " s.setProperty('--rimpo-inset-top', '35px'); s.setProperty('--rimpo-inset-bottom', '16px');"
        " });")
    page.context.new_cdp_session(page).send("Emulation.setSafeAreaInsetsOverride", {
        "insets": {"top": 35, "bottom": 16, "left": 0, "right": 0}})
    login(page, user, password)
    open_settings(page)
    bar = page.get_by_role("banner")
    box = bar.bounding_box()
    padding = bar.evaluate("(el) => getComputedStyle(el).paddingTop")
    # The bar starts at the top of the page, pads by the status bar once, then has its 64 dp row.
    assert round(box["y"]) == 0, box
    assert padding == "35px", padding
    assert round(box["height"]) == 35 + 64, box
    heading = bar.get_by_role("heading", name="Settings", exact=True)
    assert heading.evaluate("(el) => getComputedStyle(el).fontSize") == "22px"
    root_padding = page.evaluate(
        "() => { const s = getComputedStyle(document.getElementById('root'));"
        " return [s.paddingTop, s.paddingBottom]; }")
    assert root_padding == ["0px", "0px"], root_padding
    page.context.close()
    print("System bar insets counted once: the top app bar sits right under the status bar.",
          flush=True)


def agent_actions(browser):
    """A bot outside the Gateway: it declares itself in the room and its message has buttons.

    Bob plays the bot: he sends the `com.rimpo.agent` state for himself, then a notice with
    `com.rimpo.agent.actions`. Alice taps a plain button and one that asks for a date; each tap
    reaches the room as `com.rimpo.agent.action` referencing the notice. The bot's edit brings
    new buttons. Stands in for a bot that handles encryption itself and does the same in
    encrypted rooms.
    """
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    token, bot = alice["access_token"], bob["access_token"]
    name = f"cases-{stamp}"
    # Sending room state takes power level 50 here: the room's admin lets the bot declare
    # itself, as docs/agents-outside-gateway.md asks (Moderator).
    room_id = api("/createRoom", token, {
        "name": name, "preset": "private_chat", "invite": [bob["user_id"]],
        "power_level_content_override": {"users": {bob["user_id"]: 50}},
    })["room_id"]
    room = quote(room_id, safe="")
    api(f"/join/{room}", bot, {})
    api(f"/rooms/{room}/state/com.rimpo.agent/{quote(bob['user_id'], safe='')}", bot, {
        "version": 1, "name": "Triage", "e2ee": True, "provider": "openrouter",
    }, method="PUT")

    def actions(*entries):
        return {"com.rimpo.agent.actions": {"version": 1, "actions": list(entries)}}

    open_actions = actions(
        {"id": "resolve", "label": "Resolve", "style": "primary"},
        {"id": "assign_me", "label": "Take it"},
        {"id": "deadline", "label": "Deadline", "input": {"type": "date", "label": "New deadline"}},
    )
    notice = {"msgtype": "m.notice", "body": f"Case #7 {stamp}: court order", **open_actions}
    notice_id = api(f"/rooms/{room}/send/m.room.message/{stamp}-case", bot, notice,
                    method="PUT")["event_id"]

    page = new_page(browser, PHONE, touch=True)
    login(page, user, password)
    page.goto(f"{web}/home/{room}/")
    group = page.get_by_role("group", name="Actions from Triage")
    expect(group).to_be_visible(timeout=60000)
    expect(group.get_by_role("button")).to_have_count(3)
    resolve = group.get_by_role("button", name="Resolve", exact=True)
    assert_touch_target(page, resolve, size=40)
    shot(page, "agent-actions.png")

    def sent_actions():
        events = api(f"/rooms/{room}/messages?dir=b&limit=30", bot)["chunk"]
        return [event for event in events if event["type"] == "com.rimpo.agent.action"]

    def wait_action(count):
        for _ in range(60):
            found = sent_actions()
            if len(found) >= count:
                return found
            time.sleep(0.5)
        raise AssertionError(f"expected {count} action events, saw {len(sent_actions())}")

    # A plain button: the event names the action and references the notice.
    resolve.click()
    sent = page.get_by_role("status").filter(has_text="Sent to Triage")
    expect(sent).to_be_visible()
    action = wait_action(1)[0]
    assert action["sender"] == alice["user_id"], action
    assert action["content"]["action"] == "resolve", action
    assert action["content"]["version"] == 1, action
    assert action["content"]["m.relates_to"] == {
        "rel_type": "m.reference", "event_id": notice_id}, action

    # The bot answers by editing its notice: new buttons replace the old ones.
    resolved = actions({"id": "reopen", "label": "Reopen"})
    api(f"/rooms/{room}/send/m.room.message/{stamp}-edit", bot, {
        "msgtype": "m.notice", "body": f"* Case #7 {stamp}: resolved",
        "m.new_content": {"msgtype": "m.notice", "body": f"Case #7 {stamp}: resolved",
                          **resolved},
        "m.relates_to": {"rel_type": "m.replace", "event_id": notice_id},
    }, method="PUT")
    expect(group.get_by_role("button", name="Reopen", exact=True)).to_be_visible(timeout=30000)
    expect(group.get_by_role("button")).to_have_count(1)
    expect(sent).to_have_count(0)

    # A button that asks for a value first; Send stays off until the value is valid.
    api(f"/rooms/{room}/send/m.room.message/{stamp}-edit2", bot, {
        "msgtype": "m.notice", "body": f"* Case #7 {stamp}: open",
        "m.new_content": {"msgtype": "m.notice", "body": f"Case #7 {stamp}: open",
                          **open_actions},
        "m.relates_to": {"rel_type": "m.replace", "event_id": notice_id},
    }, method="PUT")
    deadline = group.get_by_role("button", name="Deadline", exact=True)
    expect(deadline).to_be_visible(timeout=30000)
    deadline.click()
    expect(deadline).to_have_attribute("aria-expanded", "true")
    field = group.get_by_label("New deadline")
    send = group.get_by_role("button", name="Send", exact=True)
    expect(send).to_be_disabled()
    field.fill("2026-12-20")
    expect(send).to_be_enabled()
    shot(page, "agent-actions-input.png")
    send.click()
    action = wait_action(2)[0]  # newest first
    assert action["content"]["action"] == "deadline", action
    assert action["content"]["value"] == "2026-12-20", action

    # A message from someone who is not a declared agent never gets buttons.
    api(f"/rooms/{room}/send/m.room.message/{stamp}-fake", token, {
        "msgtype": "m.text", "body": f"fake {stamp}",
        **actions({"id": "resolve", "label": "Fake resolve"}),
    }, method="PUT")
    expect(page.get_by_text(f"fake {stamp}")).to_be_visible(timeout=30000)
    expect(page.get_by_role("button", name="Fake resolve")).to_have_count(0)
    page.context.close()
    print("Declared agent: buttons on its notice, tap and dated input sent as "
          "com.rimpo.agent.action, its edit swaps the buttons, others never get buttons.",
          flush=True)


def agent_visual_answers(browser):
    """Tables, figures and charts an agent sends (`urn:rimpo:a2ui:work:1`).

    Bob plays a bot that declares itself, then answers with a surface that holds every data
    component, and with one that breaks the contract, whose text has to show instead. Alice
    reads a point of a chart by touch, sees it as a table and saves the numbers, on the phone
    and on the desktop. A long press and a pull on a chart still act on the message.
    """
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    bot = bob["access_token"]
    room_id = api("/createRoom", alice["access_token"], {
        "name": f"figures-{stamp}", "preset": "private_chat", "invite": [bob["user_id"]],
        "power_level_content_override": {"users": {bob["user_id"]: 50}},
    })["room_id"]
    room = quote(room_id, safe="")
    api(f"/join/{room}", bot, {})
    api(f"/rooms/{room}/state/com.rimpo.agent/{quote(bob['user_id'], safe='')}", bot, {
        "version": 1, "name": "Analyst", "e2ee": True, "provider": "openrouter",
    }, method="PUT")

    def send_surface(surface_id, body, *parts):
        components = [{"id": "root", "component": "Column", "children": [p["id"] for p in parts]},
                      *parts]
        return api(f"/rooms/{room}/send/m.room.message/{stamp}-{surface_id}", bot, {
            "msgtype": "m.notice", "body": body,
            "com.rimpo.agent.ui": {"version": "1.0", "createSurface": {
                "surfaceId": surface_id, "catalogId": "urn:rimpo:a2ui:work:1",
                "components": components}},
        }, method="PUT")["event_id"]

    # Fractions travel as strings: Matrix events cannot hold them as numbers.
    send_surface(
        "figures", "Orders of the quarter, as text",
        {"id": "intro", "component": "Text", "text": "September was the best month."},
        {"id": "stats", "component": "Stats", "items": [
            {"label": "Orders", "value": 158, "change": "+12% on Q2", "trend": "up"},
            {"label": "Revenue", "value": "48210.5", "currency": "BRL"}]},
        {"id": "table", "component": "Table", "title": "Orders by customer",
         "columns": [{"label": "Customer"}, {"label": "Orders", "type": "number"},
                     {"label": "Revenue", "type": "number", "currency": "BRL"},
                     {"label": "Share", "type": "number", "unit": "%"},
                     {"label": "Delivery address"}],
         "rows": [["=HYPERLINK(1)", 90, "1234.5", 57, "Rua das Laranjeiras, 1200"],
                  *[[f"Customer {n}", n, None, "0.5", "Avenida Paulista, 900"]
                    for n in range(2, 13)]]},
        {"id": "src", "component": "Source", "label": "orders.csv, 158 rows"},
        {"id": "chart", "component": "Chart", "kind": "line", "title": "Response time",
         "summary": "Chat got faster; there is no e-mail figure for August.", "unit": "min",
         "labels": ["Jul", "Aug", "Sep"],
         "series": [{"label": "Chat", "values": [42, "30.5", 21]},
                    {"label": "E-mail", "values": [61, None, 55]}]})
    send_surface(
        "broken", f"Broken figures {stamp}: 1, 2",
        {"id": "intro", "component": "Text", "text": "never shown"},
        {"id": "chart", "component": "Chart", "kind": "bar", "title": "One value short",
         "summary": "Two labels, one value.", "labels": ["Jul", "Aug"],
         "series": [{"label": "Orders", "values": [1]}]})

    def open_room(page):
        login(page, user, password)
        page.goto(f"{web}/home/{room}/")
        group = page.get_by_role("group", name="Interface from Analyst")
        expect(group).to_be_visible(timeout=60000)
        # A surface that breaks the contract gives way to the message's text, all of it.
        expect(page.get_by_text(f"Broken figures {stamp}: 1, 2")).to_be_visible()
        expect(page.get_by_text("never shown")).to_have_count(0)
        expect(group).to_have_count(1)
        return group

    def saved_csv(page, figure):
        with page.expect_download() as download:
            figure.get_by_role("button", name="Save as CSV").click()
        with open(download.value.path(), encoding="utf-8", newline="") as file:
            return download.value.suggested_filename, file.read()

    page = new_page(browser, PHONE, touch=True)
    group = open_room(page)
    expect(group.get_by_text("R$48,210.50")).to_be_visible()
    expect(group.get_by_role("img", name="Up")).to_be_visible()
    expect(group.get_by_text("Source: orders.csv, 158 rows")).to_be_visible()

    # The table: ten rows, then all; it scrolls inside the message and the message does not.
    table = group.get_by_role("table", name="Orders by customer")
    expect(table.get_by_role("row")).to_have_count(11)
    expect(table.get_by_role("columnheader")).to_have_count(5)
    expect(table.get_by_role("rowheader", name="=HYPERLINK(1)")).to_be_visible()
    group.get_by_role("button", name="Show all 12").click()
    expect(table.get_by_role("row")).to_have_count(13)
    scroller = group.get_by_role("region", name="Orders by customer")
    assert scroller.evaluate("(el) => el.scrollWidth > el.clientWidth")
    assert page.evaluate("document.scrollingElement.scrollWidth") <= PHONE["width"]
    first = table.get_by_role("rowheader").first
    before = first.bounding_box()["x"]
    scroller.evaluate("(el) => { el.scrollLeft = 120; }")
    assert abs(first.bounding_box()["x"] - before) < 1, "the first column stays"
    shot(page, "agent-figures-table.png")

    # The chart: one labelled image; touching a point reads its values under it.
    figure = group.locator("[data-work=chart]")
    plot = figure.get_by_role("img", name="Response time")
    plot.scroll_into_view_if_needed()
    readout = figure.locator("[data-chart-readout]")
    expect(readout).not_to_contain_text("42")
    box = plot.bounding_box()

    def tap_at(share):
        page.touchscreen.tap(box["x"] + box["width"] * share, box["y"] + box["height"] / 2)

    tap_at(0.56)
    expect(readout).to_contain_text("Aug")
    expect(readout).to_contain_text("30.5")
    expect(readout).to_contain_text("No value")
    tap_at(0.97)
    expect(readout).to_contain_text("Sep")
    shot(page, "agent-figures-chart.png")

    # A finger that stays opens the message's sheet, one that pulls replies; no point changes.
    touch = page.context.new_cdp_session(page)

    def finger(kind, share):
        points = [] if kind == "touchEnd" else [
            {"x": box["x"] + box["width"] * share, "y": box["y"] + box["height"] / 2}]
        touch.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})

    finger("touchStart", 0.3)
    page.wait_for_timeout(700)
    finger("touchEnd", 0.3)
    sheet = page.get_by_role("dialog")
    expect(sheet.get_by_role("button", name="Reply", exact=True)).to_be_visible()
    page.keyboard.press("Escape")
    expect(sheet).to_have_count(0)
    expect(readout).to_contain_text("Sep")
    plot.scroll_into_view_if_needed()
    page.wait_for_timeout(500)
    box = plot.bounding_box()
    finger("touchStart", 0.3)
    for step in range(1, 9):
        finger("touchMove", 0.3 + step * 0.05)
        page.wait_for_timeout(20)
    finger("touchEnd", 0.7)
    expect(page.get_by_role("button", name=re.compile("cancel reply", re.I))).to_be_visible()
    expect(readout).to_contain_text("Sep")

    # The same numbers as a table, and as a file.
    switch = figure.get_by_role("button", name="Show as table")
    switch.evaluate("(el) => el.scrollIntoView({ block: 'center' })")
    page.wait_for_timeout(300)
    assert_touch_target(page, switch)
    switch.click()
    expect(figure.get_by_role("table", name="Response time")).to_be_visible()
    expect(figure.get_by_role("cell", name="30.5 min")).to_be_visible()
    expect(plot).to_have_count(0)
    name, csv = saved_csv(page, figure)
    assert name == "Response time.csv", name
    assert csv == ("\ufeffCategory,Chat (min),E-mail (min)\r\n"
                   "Jul,42,61\r\nAug,30.5,\r\nSep,21,55\r\n"), repr(csv)
    page.context.close()

    # Desktop, in Portuguese and by keyboard: the numbers and the file follow the language.
    desktop = new_page(browser, DESKTOP, locale="pt-BR", color_scheme="dark")
    login(desktop, user, password, locale="pt-BR")
    desktop.goto(f"{web}/home/{room}/")
    figure = desktop.locator("[data-work=chart]")
    expect(figure).to_be_visible(timeout=60000)
    plot = figure.get_by_role("img", name="Response time")
    plot.scroll_into_view_if_needed()
    box = plot.bounding_box()
    desktop.mouse.move(box["x"] + box["width"] * 0.55, box["y"] + box["height"] / 2)
    expect(figure.locator("[data-chart-readout]")).to_contain_text("30,5")
    shot(desktop, "agent-figures-desktop.png")
    desktop.mouse.move(5, 5)
    expect(figure.locator("[data-chart-readout]")).not_to_contain_text("30,5")
    switch = figure.get_by_role("button", name="Ver como tabela")
    switch.focus()
    desktop.keyboard.press("Enter")
    expect(figure.get_by_role("table", name="Response time")).to_be_visible()
    expect(figure.get_by_role("button", name="Ver como gráfico")).to_be_focused()
    with desktop.expect_download() as download:
        desktop.locator("[data-work=table]").get_by_role(
            "button", name="Salvar como CSV").click()
    with open(download.value.path(), encoding="utf-8", newline="") as file:
        lines = file.read().split("\r\n")
    assert lines[0] == "\ufeffCustomer;Orders;Revenue (BRL);Share (%);Delivery address", lines[0]
    assert lines[1] == "'=HYPERLINK(1);90;1234,5;57;\"Rua das Laranjeiras, 1200\"", lines[1]
    assert lines[2].startswith("Customer 2;2;;0,5;"), lines[2]
    desktop.context.close()
    print("Agent figures: table, stats, chart and source drawn, a broken surface shows its text, "
          "points read by touch and mouse, long press and swipe kept, CSV in both languages.",
          flush=True)


def thread_wide_content(browser):
    """A notice with a wide table as the thread root and a reply quoting a long mention:
    the thread screen stays as wide as the phone (it used to scroll sideways)."""
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    room_id = api("/createRoom", alice["access_token"], {
        "name": f"wide-{stamp}", "preset": "private_chat", "invite": [bob["user_id"]],
    })["room_id"]
    api("/join/" + quote(room_id, safe=""), bob["access_token"], {})
    room = quote(room_id, safe="")
    rows = "".join(
        f"<tr><td>desconhecido</td><td><b>{name}</b></td><td>109.199.101.60 em {name}</td></tr>"
        for name in ("b.barracudacentral.org", "zen.spamhaus.org", "dnsbl-1.uceprotect.net")
    )
    root_id = api(f"/rooms/{room}/send/m.room.message/{stamp}-wide-root", bob["access_token"], {
        "msgtype": "m.notice", "body": "Listas de bloqueio", "format": "org.matrix.custom.html",
        "formatted_body": f"<h4>Listas de bloqueio</h4><table><tbody>{rows}</tbody></table>",
    }, method="PUT")["event_id"]
    ask_id = api(f"/rooms/{room}/send/m.room.message/{stamp}-wide-ask", alice["access_token"], {
        "msgtype": "m.text",
        "body": f"{bob['user_id']} where does this access to that site come from, can you check?",
        "format": "org.matrix.custom.html",
        "formatted_body": f'<a href="https://matrix.to/#/{bob["user_id"]}">Bob</a> where does '
                          "this access to that site come from, can you check?",
        "m.mentions": {"user_ids": [bob["user_id"]]},
        "m.relates_to": {"rel_type": "m.thread", "event_id": root_id, "is_falling_back": True,
                         "m.in_reply_to": {"event_id": root_id}},
    }, method="PUT")["event_id"]
    answer = f"wide answer {stamp}: nothing in the room matches that address yet."
    api(f"/rooms/{room}/send/m.room.message/{stamp}-wide-answer", bob["access_token"], {
        "msgtype": "m.text", "body": answer,
        "m.relates_to": {"rel_type": "m.thread", "event_id": root_id, "is_falling_back": False,
                         "m.in_reply_to": {"event_id": ask_id}},
    }, method="PUT")

    page = new_page(browser, PHONE)
    login(page, user, password)
    page.goto(f"{web}/home/{room}/?thread=" + quote(root_id, safe=""))
    expect(page.get_by_text(answer)).to_be_visible(timeout=60000)
    page.wait_for_timeout(500)
    wide = page.evaluate("""() => {
      const width = document.documentElement.clientWidth;
      return [...document.querySelectorAll('[data-message-id], [data-message-id] *')]
        .filter((el) => el.getBoundingClientRect().right > width + 1)
        .map((el) => el.tagName).slice(0, 5);
    }""")
    assert wide == [], f"thread content wider than the phone: {wide}"
    assert page.evaluate("document.scrollingElement.scrollWidth") <= PHONE["width"]
    page.context.close()
    print("Thread with a wide table and a long quoted mention: fits the phone width.", flush=True)


def send_status_room(alice, bob, encrypted):
    """A fresh room for the send-status checks, plain or end-to-end encrypted."""
    tag = "e2ee" if encrypted else "plain"
    initial = [{"type": "m.room.encryption", "state_key": "",
                "content": {"algorithm": "m.megolm.v1.aes-sha2"}}] if encrypted else []
    room_id = api("/createRoom", alice["access_token"], {
        "name": f"status-{tag}-{stamp}", "preset": "private_chat", "initial_state": initial,
        "invite": [bob["user_id"]],
    })["room_id"]
    api("/join/" + quote(room_id, safe=""), bob["access_token"], {})
    return quote(room_id, safe="")


def send_status_in(browser, alice, bob, encrypted):
    (user, password) = users[0]
    tag = "e2ee" if encrypted else "plain"
    room = send_status_room(alice, bob, encrypted)

    def server_events():
        found = api(f"/rooms/{room}/messages?dir=b&limit=30", bob["access_token"])
        return [e for e in found["chunk"]
                if e["type"] in ("m.room.message", "m.room.encrypted")]

    page = new_page(browser, PHONE)
    login(page, user, password)
    page.goto(f"{web}/home/{room}/")
    field = page.locator("[data-phone-composer] [contenteditable=true]")
    expect(field).to_be_visible(timeout=30000)
    page.wait_for_timeout(1500)

    held = []
    mode = {"fail": False, "pass": False}

    def gate(route):
        if mode["pass"]:
            route.continue_()
        elif mode["fail"]:
            route.abort()
        else:
            held.append(route)

    def watched(url):
        if "/send/m.room." in url:
            return True
        # Encrypted: hold the key traffic too, so the message waits while encrypting.
        return encrypted and not mode["fail"] and any(
            part in url for part in ("/sendToDevice/", "/keys/claim", "/keys/query"))

    def send(text):
        field.click()
        page.keyboard.type(text)
        started = time.time()
        page.keyboard.press("Enter")
        row = page.locator("[data-message-id]", has_text=text)
        row.wait_for(timeout=15000)
        return row, time.time() - started

    # Sending: on screen at once, faded, with the clock, while the server holds it.
    page.route(watched, gate)
    row, took = send(f"sending {tag} {stamp}")
    status = row.locator("[data-send-status]")
    expect(status).to_have_attribute("data-send-status", "sending", timeout=5000)
    assert took < 2, f"the message took {took:.2f}s to show"
    assert row.locator("[data-send-pending]").evaluate(
        "(el) => getComputedStyle(el).opacity") == "0.6"
    shot(page, f"send_status_{tag}_sending.png")

    # Confirmed: the clock goes away once the server has it.
    mode["pass"] = True
    for route in held:
        route.continue_()
    held.clear()
    page.unroute(watched)
    expect(status).to_have_count(0, timeout=30000)
    deadline = time.time() + 30
    while not server_events() and time.time() < deadline:
        time.sleep(0.5)
    assert server_events(), "the message never reached the server"

    # Failed: "Not sent", with "Try again" and "Delete".
    mode.update({"fail": True, "pass": False})
    page.route(watched, gate)
    row, _ = send(f"failed {tag} {stamp}")
    status = row.locator("[data-send-status]")
    expect(status).to_have_attribute("data-send-status", "failed", timeout=30000)
    expect(status).to_contain_text("Not sent")
    shot(page, f"send_status_{tag}_failed.png")
    page.unroute(watched)
    before = len(server_events())
    status.get_by_role("button", name="Try again").click()
    expect(row.locator("[data-send-status]")).to_have_count(0, timeout=30000)
    deadline = time.time() + 30
    while len(server_events()) <= before and time.time() < deadline:
        time.sleep(0.5)
    assert len(server_events()) > before, "the retried message never reached the server"

    # Delete: a failed message leaves the screen and is never sent.
    page.route(watched, gate)
    text = f"deleted {tag} {stamp}"
    row, _ = send(text)
    status = row.locator("[data-send-status]")
    expect(status).to_have_attribute("data-send-status", "failed", timeout=30000)
    count = len(server_events())
    status.get_by_role("button", name="Delete").click()
    expect(page.locator("[data-message-id]", has_text=text)).to_have_count(0, timeout=10000)
    page.unroute(watched)
    page.wait_for_timeout(1500)
    assert len(server_events()) == count, "the deleted message reached the server"
    page.context.close()
    print(f"Send status ({tag}): shown after {took:.2f}s, sending, confirmed, failed, "
          "retried and deleted.", flush=True)


def send_status(browser):
    """A sent message shows at once, faded with a clock until the server has it; a failed
    one says "Not sent" and offers "Try again" and "Delete". Plain and encrypted rooms."""
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    for encrypted in (False, True):
        send_status_in(browser, alice, bob, encrypted)

def agent_approvals(browser):
    """An administrator sees a waiting tool call from any screen, with everything it would do,
    and decides it; their own request is not theirs to approve. The Gateway is simulated here:
    its rules are covered by gateway/tests."""
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    room_id = api("/createRoom", alice["access_token"], {
        "name": f"approvals-{stamp}", "preset": "private_chat", "invite": [bob["user_id"]]
    }, method="POST")["room_id"]
    api(f"/join/{quote(room_id, safe='')}", bob["access_token"], {}, method="POST")
    expires = datetime.fromtimestamp(time.time() + 600, timezone.utc).isoformat()

    def waiting(identifier, requester, tool, risk="low"):
        return {"version": 1, "id": identifier, "status": "pending", "agent_id": "sentinel",
                "room_id": room_id, "requester": requester, "tool_id": "t" * 32,
                "tool_version": 2, "tool_name": tool, "risk": risk,
                "parameters": {"service": "billing", "replicas": 3}, "created_at": expires,
                "expires_at": expires}

    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    for viewport, scheme in ((PHONE, "light"), (DESKTOP, "dark")):
        theirs, mine = "a" * 32, "b" * 32
        pending = [waiting(theirs, bob["user_id"], "restart_service", "high"),
                   waiting(mine, alice["user_id"], "count_orders")]
        decided = []

        def gateway(route):
            path = route.request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0]
            decision = re.fullmatch(r"/approvals/([0-9a-f]{32})/decision", path)
            if decision and route.request.method == "POST":
                decided.append((decision.group(1), route.request.post_data_json))
                pending[:] = [item for item in pending if item["id"] != decision.group(1)]
                route.fulfill(json={})
            elif path == "/approvals":
                route.fulfill(json=pending)
            elif path == "/audit":
                route.fulfill(json=[{
                    "id": "c" * 24, "version": 1, "created_at": expires, "actor": bob["user_id"],
                    "action": "tool.run", "outcome": "failed", "target": "sentinel",
                    "details": {"tool_name": "restart_service"}}])
            elif path in ("/agents", "/directory/agents"):
                route.fulfill(json=[])
            else:
                route.fulfill(status=404, body="")

        page = new_page(browser, viewport, client_config=config, color_scheme=scheme)
        page.context.route("**/rimpo-gateway/**", gateway)
        login(page, user, password)
        # The way in says that something waits, on whatever screen.
        name = "Agents, 2 approvals waiting" if viewport is PHONE else re.compile("^Agents, 2 ")
        page.get_by_role("button" if viewport is PHONE else "link", name=name).click(timeout=60000)
        region = page.get_by_role("region", name="Approvals")
        cards = region.locator("[data-approval]")
        expect(cards).to_have_count(2)
        card = region.locator(f"[data-approval='{theirs}']")
        for text in ("restart_service", "high risk", "service", "billing", "replicas"):
            expect(card).to_contain_text(text)
        own = region.locator(f"[data-approval='{mine}']")
        expect(own).to_contain_text("Another administrator has to approve")
        expect(own.get_by_role("button", name="Approve")).to_have_count(0)
        shot(page, f"approvals-{scheme}.png")
        card.get_by_role("button", name="Approve", exact=True).click()
        expect(cards).to_have_count(1)
        own.get_by_role("button", name="Deny", exact=True).click()
        expect(region).to_have_count(0)
        assert decided == [(theirs, {"decision": "approve"}), (mine, {"decision": "deny"})], decided
        log = page.get_by_role("region", name="Activity log")
        log.get_by_role("button", name="Show the log").click()
        expect(log.get_by_role("list")).to_contain_text("ran a tool · restart_service · failed")
        expect(log.get_by_role("button")).to_have_count(0)
        shot(page, f"approvals-log-{scheme}.png")
        page.context.close()
    print("Agents: tool approvals and the activity log verified on phone and desktop.", flush=True)


def approval_in_room(browser):
    """A tool call that waits for an administrator, in the conversation where it was asked for:
    an administrator answers it there with everything it would do, everyone else sees only who
    asked for which tool and what became of it. Bob plays the agent; the Gateway is simulated."""
    (user, password), (other, other_password) = users
    alice, bob = api_login(user, password), api_login(other, other_password)
    token, bot = alice["access_token"], bob["access_token"]
    room_id = api("/createRoom", token, {
        "name": f"field-{stamp}", "preset": "private_chat", "invite": [bob["user_id"]],
        "power_level_content_override": {"users": {bob["user_id"]: 50}},
    })["room_id"]
    room = quote(room_id, safe="")
    api(f"/join/{room}", bot, {})
    api(f"/rooms/{room}/state/com.rimpo.agent/{quote(bob['user_id'], safe='')}", bot, {
        "version": 1, "name": "Triage", "e2ee": True, "provider": "openrouter",
    }, method="PUT")
    erin = "@erin:" + alice["user_id"].split(":", 1)[1]
    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    later = datetime.fromtimestamp(time.time() + 600, timezone.utc).isoformat()
    past = datetime.fromtimestamp(time.time() - 60, timezone.utc).isoformat()

    def content(identifier, requester, status="pending", expires=later):
        return {"msgtype": "m.notice", "body": f"{requester} wants to run weather.",
                "com.rimpo.agent.approval": {
                    "version": 1, "id": identifier, "status": status, "requester": requester,
                    "tool": "weather", "expires_at": expires}}

    def send(key, body):
        return api(f"/rooms/{room}/send/m.room.message/{stamp}-{key}", bot, body,
                   method="PUT")["event_id"]

    for number, (viewport, scheme) in enumerate(((PHONE, "light"), (DESKTOP, "dark"))):
        theirs, mine, old = (f"{number}{letter}" * 16 for letter in "abc")
        send(f"old{number}", content(old, erin, expires=past))
        event_id = send(f"theirs{number}", content(theirs, erin))
        pending, decided = [], []

        def gateway(route):
            path = route.request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0]
            if path == f"/approvals/{theirs}/decision":
                decided.append(route.request.post_data_json)
                pending.clear()
                route.fulfill(json={})
            elif path == "/approvals":
                route.fulfill(json=pending)
            elif path in ("/agents", "/directory/agents"):
                route.fulfill(json=[])
            else:
                route.fulfill(status=404, body="")

        page = new_page(browser, viewport, client_config=config, color_scheme=scheme)
        page.context.route("**/rimpo-gateway/**", gateway)
        login(page, user, password)
        page.goto(f"{web}/home/{room}/")
        # Without the Gateway's list there is nothing to answer, only the state of things.
        notices = page.locator("[data-approval-notice]")
        waiting = page.locator("[data-approval-notice='pending']")
        expect(waiting).to_contain_text("An administrator can answer until", timeout=60000)
        expect(page.locator("[data-approval-notice='expired']").last).to_contain_text(
            "Nobody answered in time")
        expect(notices.get_by_role("button")).to_have_count(0)

        # A request that arrives is looked up at once, not at the next interval.
        pending.append({
            "version": 1, "id": theirs, "status": "pending", "agent_id": "triage",
            "room_id": room_id, "requester": erin, "tool_id": "t" * 32, "tool_version": 1,
            "tool_name": "weather", "risk": "high", "permissions": ["https://api.example.org"],
            "parameters": {"city": "Olinda"}, "created_at": later, "expires_at": later})
        page.reload()
        card = page.locator(f"[data-approval='{theirs}']")
        expect(card).to_be_visible(timeout=60000)
        for text in ("erin", "weather", "Olinda", "Reads from api.example.org", "high risk"):
            expect(card).to_contain_text(text)
        shot(page, f"approval-room-{scheme}.png")
        card.get_by_role("button", name="Approve", exact=True).click()
        expect(card).to_have_count(0)
        approved = page.locator("[data-approval-notice='approved']")
        expect(approved).to_have_count(number + 1)
        assert decided == [{"decision": "approve"}], decided
        # The agent's edit says the same to everyone, also after a reload.
        done = content(theirs, erin, "approved")
        send(f"done{number}", {**done, "body": f"* {done['body']}", "m.new_content": done,
                               "m.relates_to": {"rel_type": "m.replace", "event_id": event_id}})
        send(f"mine{number}", content(mine, alice["user_id"], "denied"))
        denied = page.locator("[data-approval-notice='denied']").last
        expect(denied).to_contain_text("You asked to run weather")
        expect(denied).to_contain_text("Denied")
        page.reload()
        expect(approved).to_have_count(number + 1, timeout=60000)
        shot(page, f"approval-room-done-{scheme}.png")
        page.context.close()
    print("Agents: an approval asked for and answered in the room verified.", flush=True)


def unsaved_agent(browser):
    """On the desktop nothing closes over an agent's unsaved changes without asking: a click
    outside the window, Escape and the other sections of Settings."""
    user, password = users[0]
    agent = {"id": "sentinel", "matrix_user_id": users[1][0] if users[1][0].startswith("@")
             else "@sentinel:example.org", "name": "Sentinel", "description": "",
             "system_prompt": "Help.", "model": "test/model", "provider": "openrouter",
             "temperature": 0.4, "max_tokens": 512, "daily_request_limit": 20, "enabled": False,
             "rooms": {}}

    def gateway(route):
        path = route.request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0]
        if path == "/agents":
            route.fulfill(json=[agent])
        elif path in ("/approvals", "/directory/agents") or path.endswith("/executions"):
            route.fulfill(json=[])
        else:
            route.fulfill(status=404, body="")

    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    page = new_page(browser, DESKTOP, client_config=config)
    page.context.route("**/rimpo-gateway/**", gateway)
    login(page, user, password)
    page.get_by_role("button", name="Settings", exact=True).click(timeout=60000)
    agents = page.get_by_role("button", name="Agents", exact=True)
    agents.click()
    page.get_by_role("button", name="Open: Sentinel").click()
    name = page.get_by_role("textbox", name="Name", exact=True)
    # A slow machine: the question comes even when the click follows the edit at once.
    page.context.new_cdp_session(page).send("Emulation.setCPUThrottlingRate", {"rate": 12})
    name.fill("Sentinel two")
    question = page.get_by_role("dialog", name="Discard changes?")
    account = page.get_by_role("button", name="Account", exact=True)

    def leave_by_escape():
        agents.focus()
        page.keyboard.press("Escape")

    for leave in (lambda: page.mouse.click(5, 5), leave_by_escape, account.click):
        leave()
        expect(question).to_be_visible(timeout=20000)
        question.get_by_role("button", name="Keep editing", exact=True).click()
        expect(question).to_have_count(0, timeout=20000)
        expect(name).to_have_value("Sentinel two")
    account.click()
    question.get_by_role("button", name="Discard", exact=True).click()
    expect(name).to_have_count(0, timeout=20000)
    expect(account).to_have_attribute("aria-pressed", "true")
    # With nothing to lose, the window closes as before.
    page.mouse.click(5, 5)
    expect(account).to_have_count(0, timeout=20000)
    page.context.close()
    print("Settings: unsaved changes to an agent are kept unless discarded.", flush=True)


def join_requests(browser):
    """Asking to join on the phone, and answering from Activity on the desktop."""
    (user, password), (other, other_password) = users
    alice, bob = api_login(user, password), api_login(other, other_password)

    def knock_room(name):
        return api("/createRoom", alice["access_token"], {
            "name": f"{name}-{stamp}", "preset": "private_chat",
            "initial_state": [{"type": "m.room.join_rules", "state_key": "",
                               "content": {"join_rule": "knock"}}],
        })["room_id"]

    def membership(room_id):
        path = f"/rooms/{quote(room_id, safe='')}/state/m.room.member/"
        return api(path + quote(bob["user_id"], safe=""), alice["access_token"])["membership"]

    asked, declined = knock_room("ask"), knock_room("refuse")
    phone = new_page(browser, PHONE)
    login(phone, other, other_password)
    # An account that already uses encryption is first asked to confirm this device.
    skip = phone.get_by_role("button", name="Skip for now", exact=True)
    tabs = phone.get_by_role("navigation", name="Primary")
    phone.wait_for_timeout(3000)
    expect(skip.or_(tabs).first).to_be_visible(timeout=60000)
    if skip.count():
        skip.click()
        phone.get_by_role("dialog", name="Skip verification?").get_by_role(
            "button", name="Skip", exact=True).click()
        expect(tabs).to_be_visible()
    phone.goto(f"{web}/home/{quote(asked, safe='')}/")
    phone.get_by_role("button", name="Ask to join", exact=True).click(timeout=60000)
    expect(phone.get_by_role("status").filter(has_text="Request sent")).to_be_visible(timeout=20000)
    shot(phone, "join-request-sent.png")
    assert membership(asked) == "knock"
    # It still says so when the page is opened again.
    phone.reload()
    expect(phone.get_by_role("status").filter(has_text="Request sent")).to_be_visible(timeout=60000)
    api(f"/knock/{quote(declined, safe='')}", bob["access_token"], {"reason": "from sales"})

    desk = new_page(browser, DESKTOP)
    login(desk, user, password)
    desk.goto(web + "/inbox/invites/")
    row = desk.locator("[data-join-request]").filter(has_text=f"ask-{stamp}")
    refused = desk.locator("[data-join-request]").filter(has_text=f"refuse-{stamp}")
    expect(row).to_be_visible(timeout=60000)
    expect(refused).to_contain_text("from sales")
    shot(desk, "join-requests.png")
    row.get_by_role("button", name="Let in", exact=True).click()
    expect(row.get_by_role("status")).to_contain_text("can join now")
    refused.get_by_role("button", name="Decline", exact=True).click()
    expect(refused.get_by_role("status")).to_have_text("Request declined")
    expect(desk.locator("[data-join-request]").filter(has_text=stamp)).to_have_count(
        0, timeout=15000)
    assert membership(asked) == "invite" and membership(declined) == "leave"
    # Bob was let in while his screen was open, or opens it again: the button now joins.
    phone.goto(f"{web}/home/{quote(asked, safe='')}/")
    phone.get_by_role("button", name="Join room", exact=True).click(timeout=60000)
    expect(phone.locator("[data-phone-intro]")).to_be_visible(timeout=30000)
    assert membership(asked) == "join"
    phone.context.close()
    desk.context.close()

    # A space inside a space can ask for a request too.
    server = alice["user_id"].split(":", 1)[1]
    outer = api("/createRoom", alice["access_token"], {
        "name": f"outer-{stamp}", "preset": "public_chat", "creation_content": {"type": "m.space"},
        "invite": [bob["user_id"]]})["room_id"]
    inner = api("/createRoom", alice["access_token"], {
        "name": f"inner-{stamp}", "preset": "private_chat", "creation_content": {"type": "m.space"},
        "initial_state": [{"type": "m.room.join_rules", "state_key": "",
                           "content": {"join_rule": "knock"}}]})["room_id"]
    api(f"/rooms/{quote(outer, safe='')}/state/m.space.child/{quote(inner, safe='')}",
        alice["access_token"], {"via": [server]}, method="PUT")
    api(f"/join/{quote(outer, safe='')}", bob["access_token"], {})
    desk = new_page(browser, DESKTOP)
    login(desk, other, other_password)
    desk.goto(f"{web}/{quote(outer, safe='')}/lobby/")
    space = desk.get_by_role("button", name=re.compile(f"inner-{stamp}"))
    expect(space).to_contain_text("Ask to join", timeout=60000)
    shot(desk, "join-request-space.png")
    space.click()
    expect(desk.get_by_role("status").filter(has_text="Request")).to_be_visible(timeout=20000)
    assert membership(inner) == "knock"
    desk.context.close()
    # Withdrawn, or it would keep asking Alice in Activity.
    leave = f"/rooms/{quote(inner, safe='')}/leave"
    api(leave, bob["access_token"], {}, method="POST")
    print("Join requests: asked on the phone, let in and declined from Activity.", flush=True)


def expired_session(browser):
    """The server ends the session and lets the device keep its data: the sign-in screen says whose
    it was, and signing in again keeps the same device."""
    user, password = users[0]
    page = new_page(browser, PHONE)
    login(page, user, password)
    device = page.evaluate("localStorage.getItem('cinny_device_id')")
    ended = {"errcode": "M_UNKNOWN_TOKEN", "error": "Session expired", "soft_logout": True}
    page.context.route("**/_matrix/client/*/sync?*",
                       lambda route: route.fulfill(status=401, json=ended))
    notice = page.locator("[data-expired-session]")
    expect(notice).to_contain_text(f"@{user}:", timeout=60000)
    shot(page, "expired-session.png")
    page.context.unroute("**/_matrix/client/*/sync?*")
    page.get_by_role("button", name="Sign in", exact=True).click()
    expect(page.locator("input[name=usernameInput]")).to_have_value(user)
    page.locator("input[name=passwordInput]").fill(password)
    page.get_by_role("button", name="Sign in", exact=True).click()
    page.wait_for_url(re.compile("/(home|verify)/"), timeout=60000)
    assert page.evaluate("localStorage.getItem('cinny_device_id')") == device
    page.context.close()
    print("Expired session: whose it was, and the same device after signing in.", flush=True)


def agent_encryption(browser):
    """An administrator turns on encrypted rooms for an agent, gives it one, and follows its
    device through a reset, the account's password and people's changed identities. The Gateway
    is simulated: gateway/tests/test_encryption.py covers its rules and the cryptography."""
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    agent_password = f"agent-secret-{stamp}"
    encryption_event = {"type": "m.room.encryption", "state_key": "",
                        "content": {"algorithm": "m.megolm.v1.aes-sha2"}}
    rooms = {}
    for name, state in (("open", []), ("vault", [encryption_event])):
        room_id = api("/createRoom", alice["access_token"], {
            "name": f"{name}-{stamp}", "preset": "private_chat", "invite": [bob["user_id"]],
            "initial_state": state}, method="POST")["room_id"]
        api(f"/join/{quote(room_id, safe='')}", bob["access_token"], {}, method="POST")
        rooms[name] = room_id
    ana, rui = f"@ana-{stamp}:example.org", f"@rui-{stamp}:example.org"
    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}

    for viewport, scheme in ((PHONE, "light"), (DESKTOP, "dark"), (PHONE, "dark"),
                             (DESKTOP, "light")):
        phone = viewport is PHONE
        kind = f"{'phone' if phone else 'desktop'}-{scheme}"
        # Settings the client has no form for; a save must not lose them.
        others = {"room_memory": True, "delegates": ["planner"], "autonomous_tools": False,
                  "mcp": {"enabled": True, "approval": "none"}, "newer_setting": {"kept": [1]}}
        store = {"sentinel": {
            "id": "sentinel", "matrix_user_id": bob["user_id"], "name": "Sentinel",
            "description": "", "system_prompt": "You write release notes.", "model": "test/model",
            "provider": "openrouter", "temperature": 0.4, "max_tokens": 512,
            "daily_request_limit": 20, "enabled": True, "rooms": {},
            "encryption": {"enabled": False, "devices": "cross_signed"}, **others}}
        device = {"state": "device_changed", "device_id": "OLDDEVICE", "cross_signed": True,
                  "fingerprint": "p1Jx8pUaXJ0m3V7sQ2kLw9ZyB4nTfGhRcEoIdKvMtSg",
                  "changed_identities": {ana: ["A1b2C3d4E5f6G7h8"], rui: ["R1r1", "R2r2"]}}
        gate = {"crypto": False, "puts": [], "posts": []}

        def gateway(route):
            request = route.request
            path = unquote(request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0])
            refuse = lambda status, detail: route.fulfill(status=status, json={"detail": detail})
            if path == "/agents":
                route.fulfill(json=list(store.values()))
            elif path == "/agents/sentinel" and request.method == "PUT":
                body = request.post_data_json
                if body["encryption"]["enabled"] and not gate["crypto"]:
                    refuse(422, "encrypted rooms are not configured on this Gateway")
                    return
                gate["puts"].append(body)
                store["sentinel"] = body
                route.fulfill(json=body)
            elif path == "/agents/sentinel/encryption":
                route.fulfill(json=device)
            elif path.startswith("/agents/sentinel/encryption/"):
                action, body = path.split("/encryption", 1)[1], request.post_data_json
                gate["posts"].append((action, body))
                if action == "/reset" and device["state"] == "device_changed":
                    device.update(state="cross_signing_refused", device_id="NEWDEVICE")
                elif action == "/cross-signing" and body["password"] != agent_password:
                    refuse(409, "still not ready: cross_signing_refused")
                    return
                elif action == "/cross-signing":
                    device.update(state="ready")
                elif action == f"/identities/{ana}/accept":
                    device["changed_identities"].pop(ana)
                else:
                    refuse(409, "refused")
                    return
                route.fulfill(status=204, body="")
            elif path in ("/directory/agents", "/approvals") or path.endswith("/executions"):
                route.fulfill(json=[])
            else:
                route.fulfill(status=404, body="")

        page = new_page(browser, viewport, client_config=config, color_scheme=scheme)
        logged = []
        page.on("console", lambda message: logged.append(message.text))
        page.context.route("**/rimpo-gateway/**", gateway)
        login(page, user, password)

        def open_agent():
            if phone:
                page.get_by_role("button", name=re.compile(r"^Sentinel AI\b")).click(timeout=30000)
                page.wait_for_url("**/agents-manage/sentinel/")
            else:
                page.get_by_role("button", name="Open: Sentinel").click(timeout=30000)
            expect(page.get_by_role("heading", name="Sentinel", exact=True)).to_be_visible()

        def room(name):
            label = f"#{name}-{stamp}"
            return page.get_by_role("switch", name=re.compile("^" + label) if phone else label)

        def choose_devices(choice):
            if phone:
                page.get_by_role("button", name=re.compile("^Devices it trusts")).click()
                sheet = page.get_by_role("dialog", name="Devices it trusts")
                shot(page, f"agent-encryption-devices-{kind}.png")
                sheet.get_by_role("radio", name=re.compile("^" + choice)).click()
                expect(sheet).to_have_count(0)
            else:
                page.get_by_role("button", name=re.compile("^Devices it trusts")).click()
                page.get_by_role("menuitemradio", name=re.compile("^" + choice)).click()

        page.goto(web + ("/agents-manage/" if phone else "/agents/"))
        if not phone:
            page.get_by_role("button", name="Manage agents").click(timeout=60000)
            expect(page.get_by_role("button", name="Open: Sentinel")).to_be_visible(timeout=30000)
            shot(page, f"agent-list-{kind}.png")
        open_agent()

        # Off by default, with what it means; encrypted rooms are not offered.
        works = page.get_by_role("switch", name=re.compile("^Works in encrypted rooms"))
        expect(works).to_have_attribute("aria-checked", "false")
        expect(page.get_by_text("sends what people ask it to OpenRouter")).to_be_visible()
        expect(room("open")).to_be_visible(timeout=30000)
        expect(room("vault")).to_have_count(0)
        shot(page, f"agent-editor-{kind}.png")

        works.click()
        expect(room("vault")).to_be_visible(timeout=30000)
        choose_devices("Any device")
        room("vault").click()
        expect(room("vault")).to_have_attribute("aria-checked", "true")
        works.scroll_into_view_if_needed()
        shot(page, f"agent-encryption-on-{kind}.png")

        # A Gateway without a key: said in its own words, and nothing is lost.
        save = page.get_by_role("button", name="Save", exact=True)
        save.click()
        expect(page.get_by_role("alert")).to_contain_text("isn’t ready for agents in encrypted")
        expect(page.get_by_role("alert")).to_be_in_viewport()
        assert gate["puts"] == []
        shot(page, f"agent-encryption-unconfigured-{kind}.png")

        # Another administrator changes something meanwhile. The save writes only what was
        # edited here over it, and every setting this client does not know survives.
        gate["crypto"] = True
        store["sentinel"]["room_memory"] = False
        store["sentinel"]["daily_request_limit"] = 77
        save.click()
        if phone:
            page.wait_for_url("**/agents-manage/")
        else:
            expect(page.get_by_text("Saved.", exact=True)).to_be_visible()
            expect(save).to_be_disabled()
        [body] = gate["puts"]
        assert {key: body[key] for key in others} == {**others, "room_memory": False}, body
        assert body["daily_request_limit"] == 77, body
        assert body["encryption"] == {"enabled": True, "devices": "any"}, body
        assert body["rooms"] == {rooms["vault"]: {
            "share_with_provider": "openrouter", "allowed_senders": [alice["user_id"]]}}, body
        if phone:
            open_agent()

        # The device: what is wrong, and only the action that the Gateway takes now.
        status = page.locator("[data-encryption-state]")
        expect(status).to_have_attribute("data-encryption-state", "device_changed", timeout=30000)
        expect(status).to_contain_text("doesn’t answer in any room")
        expect(page.get_by_text("p1Jx 8pUa XJ0m 3V7s Q2kL w9Zy B4nT fGhR cEoI dKvM tSg")
               ).to_be_visible()
        expect(page.get_by_role("button", name="Replace its identity…")).to_have_count(0)
        status.scroll_into_view_if_needed()
        expect(save).to_be_in_viewport()
        shot(page, f"agent-encryption-status-{kind}.png")
        page.get_by_role("button", name="Reset encryption…").click()
        confirm = page.get_by_role("dialog", name="Reset encryption for Sentinel?")
        shot(page, f"agent-encryption-reset-{kind}.png")
        assert gate["posts"] == []
        confirm.get_by_role("button", name="Reset", exact=True).click()
        expect(confirm).to_have_count(0)

        # The account's password: refused once, then taken, and kept nowhere.
        expect(status).to_have_attribute("data-encryption-state", "cross_signing_refused")
        expect(page.get_by_role("button", name="Reset encryption…")).to_have_count(0)
        page.get_by_role("button", name="Replace its identity…").click()
        ask = page.get_by_role("dialog", name="Replace the agent’s identity?")
        expect(ask).to_contain_text(bob["user_id"])
        field = ask.get_by_label("Password of the agent’s account", exact=True)
        expect(field).to_have_attribute("type", "password")
        field.fill("not it")
        ask.get_by_role("button", name="Replace", exact=True).click()
        expect(ask).to_contain_text("didn’t accept this password")
        shot(page, f"agent-encryption-password-{kind}.png")
        field.fill(agent_password)
        ask.get_by_role("button", name="Replace", exact=True).click()
        expect(ask).to_have_count(0)
        expect(status).to_have_attribute("data-encryption-state", "ready")
        kept = page.evaluate("JSON.stringify([{...localStorage}, {...sessionStorage}, location.href])")
        assert agent_password not in kept + "".join(logged)

        # Changed identities: one can be accepted after a warning, several can't.
        several = page.locator(f"[data-changed-identity='{rui}']")
        expect(several).to_contain_text("more than one new identity")
        expect(several.get_by_role("button")).to_have_count(0)
        one = page.locator(f"[data-changed-identity='{ana}']")
        expect(one).to_contain_text("someone may be pretending to be them")
        expect(one).to_contain_text("A1b2 C3d4 E5f6 G7h8")
        one.scroll_into_view_if_needed()
        shot(page, f"agent-encryption-identities-{kind}.png")
        one.get_by_role("button", name="Accept new identity…").click()
        sure = page.get_by_role("dialog", name=f"Accept ana-{stamp}’s new identity?")
        expect(sure).to_contain_text(ana)
        shot(page, f"agent-encryption-accept-{kind}.png")
        sure.get_by_role("button", name="I checked, accept").click()
        expect(one).to_have_count(0)
        assert gate["posts"] == [
            ("/reset", None), ("/cross-signing", {"password": "not it"}),
            ("/cross-signing", {"password": agent_password}),
            (f"/identities/{ana}/accept", {"key": "A1b2C3d4E5f6G7h8"})], gate["posts"]

        # Turned off again, the encrypted room stays in the list and says that it is paused.
        works.click()
        expect(page.get_by_text("Encrypted: it doesn’t answer here")).to_be_visible()
        if not phone:
            page.get_by_role("button", name="All agents").click()
            question = page.get_by_role("dialog", name="Discard changes?")
            question.get_by_role("button", name="Discard", exact=True).click()
            expect(page.get_by_role("button", name="Open: Sentinel")).to_be_visible()
        page.context.close()
    print("Agents in encrypted rooms: settings, rooms, device status, reset, password and changed "
          "identities verified on phone and desktop with a simulated Gateway.", flush=True)


# Stands in for the activity's share, notification and launcher bridges.
FAKE_ANDROID_ACTIONS = """
window.__posted = { ui: [], notifications: [], share: [] };
window.rimpoAndroidUi = { postMessage: (m) => window.__posted.ui.push(JSON.parse(m)) };
window.rimpoAndroidNotifications = { postMessage: (m) => {
  if (m.startsWith('{')) window.__posted.notifications.push(JSON.parse(m));
} };
window.__shared = undefined;
const listeners = new Set();
const position = {};
window.rimpoAndroidShare = {
  addEventListener: (_, listener) => listeners.add(listener),
  removeEventListener: (_, listener) => listeners.delete(listener),
  postMessage: (text) => {
    const m = JSON.parse(text);
    window.__posted.share.push(m);
    if (m.type === 'drop') { window.__shared = undefined; return; }
    let answer;
    if (m.type === 'take') {
      const { contents, ...share } = window.__shared ?? {};
      answer = window.__shared ? { share } : {};
    } else {
      if (m.first) position[m.file] = 0;
      const data = window.__shared.contents[m.file][position[m.file]++];
      answer = data === undefined ? { state: 'end' } : { state: 'data', data };
    }
    const data = JSON.stringify({ request: m.request, ...answer });
    setTimeout(() => listeners.forEach((listener) => listener({ data })));
  },
};
window.__share = (share) => {
  window.__shared = share;
  window.dispatchEvent(new Event('rimpo-share'));
};
"""


# Stands in for the activity's answers about receiving messages in the background.
FAKE_ANDROID_BACKGROUND = """
window.__background = { allowed: true, battery: false, restricted: false, state: 'connected' };
window.__asked = 0;
const heard = new Set();
const answer = () => setTimeout(() =>
  heard.forEach((listener) => listener({ data: JSON.stringify(window.__background) })));
window.rimpoAndroidBackground = {
  addEventListener: (_, listener) => heard.add(listener),
  removeEventListener: (_, listener) => heard.delete(listener),
  postMessage: (m) => { if (m === 'battery') window.__asked += 1; else answer(); },
};
const permission = window.rimpoAndroidNotifications;
const post = permission.postMessage;
permission.postMessage = (m) => {
  if (m === 'state' || m === 'request') setTimeout(() => permission.onmessage?.({ data: 'granted' }));
  else post(m);
};
"""


# Stands in for the desktop app's commands: a session kept, and an icon if there is a place for it.
FAKE_DESKTOP_APP = """
window.__kept = [];
window.__TAURI_INTERNALS__ = { invoke: async (command, args) => {
  const name = '__session';
  if (command === 'load_session') return JSON.parse(localStorage.getItem(name));
  if (command === 'save_session') localStorage.setItem(name, JSON.stringify(args.session));
  if (command === 'clear_session') localStorage.removeItem(name);
  if (command === 'notification_permission') return 'granted';
  if (command === 'keep_running') {
    window.__kept.push(args);
    return args.keep && !localStorage.getItem('__noPlace');
  }
  return null;
} };
"""


def closed_window(browser):
    """What the page tells the desktop apps about running without a window, and its switch, on the
    desktop and in a narrow window. The icon itself was exercised in the Linux app."""
    user, password = users[0]
    page = new_page(browser, DESKTOP)
    page.add_init_script(FAKE_DESKTOP_APP)
    login(page, user, password)
    page.wait_for_function("window.__kept.at(-1)?.keep === true", timeout=30000)
    told = page.evaluate("window.__kept.at(-1)")
    assert not told["inCall"] and told["words"]["quit"] == "Quit Rimpo", told
    page.get_by_role("button", name="Settings", exact=True).click(timeout=60000)
    page.get_by_role("button", name="Notifications", exact=True).click()
    title = page.get_by_text("Running after closing the window", exact=True)
    expect(title).to_be_visible(timeout=30000)
    expect(page.get_by_text("use the icon near the clock.")).to_be_visible()
    title.scroll_into_view_if_needed()
    page.wait_for_timeout(500)
    shot(page, "closed-window-desktop.png")
    page.get_by_role("switch", name="Running after closing the window").click()
    page.wait_for_function("window.__kept.at(-1).keep === false")
    expect(page.get_by_text("Off. Closing the window quits Rimpo.")).to_be_visible()
    page.get_by_role("switch", name="Running after closing the window").click()
    page.wait_for_function("window.__kept.at(-1).keep === true")

    # A desktop without a place for the icon: the switch says what closing does there.
    page.evaluate("localStorage.setItem('__noPlace', '1')")
    page.set_viewport_size(PHONE)
    page.goto(f"{web}/#/settings/notifications/")
    page.reload()
    row = page.get_by_role("switch", name=re.compile("^Running after closing the window"))
    expect(row).to_contain_text("This desktop has no place for the Rimpo icon", timeout=60000)
    shot(page, "closed-window-narrow.png")
    page.context.close()
    print("Closed window: what the desktop app is told, the switch and a desktop without a place "
          "for the icon verified.", flush=True)


def android_background(browser):
    """Messages while the app is closed: what the page tells the Android app, the question about
    the battery, the settings, a message that came while the connection was lost, and nothing
    marked as read out of sight. The Kotlin side has its own tests on an emulator."""
    (user, password), (other, other_password) = users[:2]
    alice, bob = api_login(user, password), api_login(other, other_password)
    room_id = api("/createRoom", alice["access_token"], {
        "name": f"background-{stamp}", "preset": "private_chat", "invite": [bob["user_id"]]})["room_id"]
    room = quote(room_id, safe="")
    api(f"/join/{room}", bob["access_token"], {})

    def send(body):
        return api(f"/rooms/{room}/send/m.room.message/{quote(body, safe='')}-{stamp}",
                   bob["access_token"], {"msgtype": "m.text", "body": body}, method="PUT")["event_id"]

    page = new_page(browser, PHONE, touch=True, service_workers="block")
    page.add_init_script(FAKE_ANDROID_ACTIONS + FAKE_ANDROID_BACKGROUND)
    login(page, user, password)

    def posted(kind):
        return page.evaluate(
            "(kind) => window.__posted.notifications.filter((m) => m.type === kind)", kind)

    def until(check, what):
        for _ in range(120):
            if check():
                return
            page.wait_for_timeout(250)
        raise AssertionError(what)

    # Asked once, with the reason first.
    question = page.get_by_role("dialog", name="Receive messages on time?")
    expect(question).to_be_visible(timeout=60000)
    wait_settled(question)
    shot(page, "background-question.png")
    question.get_by_role("button", name="Allow", exact=True).click()
    until(lambda: page.evaluate("window.__asked") == 1, "Android's own question was not opened")
    expect(question).to_have_count(0)
    config = posted("config")[-1]
    assert config["enabled"] and config["words"]["reply"] == "Reply", config
    assert all(config["words"].values()), config

    # The settings say how it goes.
    page.goto(f"{web}/settings/notifications/")
    closed = page.get_by_role("switch", name=re.compile("^Messages while the app is closed"))
    expect(closed).to_contain_text("Connected to your server", timeout=60000)
    expect(question).to_have_count(0)
    battery = page.get_by_role("button", name=re.compile("^Battery use"))
    expect(battery).to_contain_text("Limited")
    cut = "(row) => [...row.querySelectorAll('span')].some((one) => one.scrollWidth > one.clientWidth + 1)"
    assert not battery.evaluate(cut), "the battery's state is cut"
    shot(page, "background-settings.png")
    battery.click()
    until(lambda: page.evaluate("window.__asked") == 1, "the battery row did nothing")
    page.evaluate("""Object.assign(window.__background, { battery: true, state: 'retrying' });
        window.dispatchEvent(new Event('rimpo-app-resume'))""")
    expect(closed).to_contain_text("No connection")
    expect(page.get_by_text("Unrestricted")).to_be_visible()
    page.get_by_role("button", name="Send a test notification").click()
    until(lambda: posted("about"), "no test notification")
    closed.click()
    until(lambda: posted("config")[-1]["enabled"] is False, "it was not turned off")
    expect(battery).to_have_count(0)
    closed.click()
    until(lambda: posted("config")[-1]["enabled"], "it was not turned on again")

    # Left open behind another app, a conversation is not read by itself.
    page.goto(f"{web}/home/{room}/")
    expect(page.get_by_role("textbox").first).to_be_visible(timeout=60000)
    seen = send("on screen")
    expect(page.get_by_text("on screen", exact=True)).to_be_visible()
    until(lambda: seen in [m["event"] for m in posted("seen")], "what is on screen was not reported")

    def unread():
        found = api("/notifications?limit=20", alice["access_token"])["notifications"]
        return [n["event"]["event_id"] for n in found if n["room_id"] == room_id and not n["read"]]
    until(lambda: seen not in unread(), "a message on screen was not marked as read")

    # A reminder is handed to the Android app, which rings for it with the page gone too.
    page.wait_for_timeout(1000)
    long_press(page, page.get_by_text("on screen", exact=True))
    page.get_by_role("button", name="Remind me", exact=True).click()
    remind = page.get_by_role("dialog", name="Remind me")
    expect(remind.get_by_text("Rimpo notifies you even while it’s closed.")).to_be_visible()
    wait_settled(remind)
    shots_light_and_dark(page, "background-remind")
    remind.get_by_role("button", name="Tomorrow morning").click()
    expect(remind).to_have_count(0)
    until(lambda: posted("reminders")[-1]["items"], "the Android app was not told of the reminder")
    [handed] = posted("reminders")[-1]["items"]
    assert (handed["room"], handed["event"]) == (room_id, seen), handed
    assert handed["title"] == f"background-{stamp}" and "Message from" in handed["text"], handed
    assert handed["due"] > time.time() * 1000, handed
    reminders_path = f"/user/{quote(alice['user_id'], safe='')}/account_data/com.rimpo.reminders"
    api(reminders_path, alice["access_token"], {"version": 1, "items": []}, "PUT")
    until(lambda: posted("reminders")[-1]["items"] == [], "a removed reminder would still ring")
    page.evaluate("""window.rimpoAppForeground = false;
        window.dispatchEvent(new Event('rimpo-app-pause'))""")
    behind = send("behind another app")
    until(lambda: behind in [m["event"] for m in posted("message")], "no notification from behind")
    page.wait_for_timeout(2500)
    assert behind in unread(), "marked as read while nobody was looking"

    # The connection is lost and comes back: what came meanwhile still notifies.
    page.context.set_offline(True)
    page.wait_for_timeout(1500)
    lost = send("while offline")
    page.wait_for_timeout(1500)
    page.context.set_offline(False)
    until(lambda: lost in [m["event"] for m in posted("message")], "a message was lost with the connection")
    page.evaluate("""window.rimpoAppForeground = true;
        window.dispatchEvent(new Event('rimpo-app-resume'))""")
    until(lambda: not unread(), "coming back did not mark the room as read")
    page.context.close()
    print("Android in the background: the battery question, settings, unread while out of sight and "
          "messages from a lost connection verified with a simulated activity.", flush=True)


def copy_message_text(browser):
    """Holding a message opens its actions and selects nothing under them; "Copy text" copies all
    of it, and "Select" opens the whole text to copy a part. Desktop Chromium doesn't select a word
    under a held finger as Android does, so what is checked is that the text can't be selected."""
    user, password = users[0]
    alice = api_login(user, password)
    room_id = api("/createRoom", alice["access_token"], {
        "name": f"copy-{stamp}", "preset": "private_chat"})["room_id"]
    room = quote(room_id, safe="")
    body = "Think about titles and images.\nThe second line has the address to copy."
    api(f"/rooms/{room}/send/m.room.message/copy-{stamp}", alice["access_token"],
        {"msgtype": "m.text", "body": body}, method="PUT")
    page = new_page(browser, PHONE, touch=True)
    page.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=web)
    login(page, user, password)
    page.goto(f"{web}/home/{room}/")
    message = page.locator("[data-message-id] [data-message-body]").filter(has_text="Think about")
    expect(message).to_be_visible(timeout=60000)
    page.wait_for_timeout(1000)
    sheet = page.get_by_role("dialog", name="Message actions")
    choose = page.get_by_role("dialog", name="Select text")
    cdp = page.context.new_cdp_session(page)

    def hold(x, y):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        page.wait_for_timeout(900)
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

    def hold_message():
        box = message.bounding_box()
        hold(box["x"] + 20, box["y"] + 10)
        expect(sheet).to_be_visible()

    selected = lambda: page.evaluate("getSelection().toString()")
    clipboard = lambda: page.evaluate("navigator.clipboard.readText()")

    selectable = message.evaluate("""(body) => [body, ...body.querySelectorAll('*')]
        .filter((one) => getComputedStyle(one).userSelect !== 'none').length""")
    assert selectable == 0, "Android would select a word under the sheet"
    hold_message()
    assert selected() == "", selected()
    wait_settled(sheet)
    shot(page, "copy-sheet.png")
    sheet.get_by_role("button", name="Copy text", exact=True).click()
    expect(sheet.get_by_role("button", name="Copied to clipboard", exact=True)).to_be_visible()
    expect(sheet).to_have_count(0)
    assert clipboard() == body, clipboard()

    hold_message()
    sheet.get_by_role("button", name=re.compile("Select$")).click()
    expect(choose.get_by_role("button", name="Copy all", exact=True)).to_be_visible()
    wait_settled(choose)
    text = choose.get_by_text("Think about titles")
    text.dblclick(position={"x": 20, "y": 12})
    copy = choose.get_by_role("button", name="Copy selection", exact=True)
    expect(copy).to_be_visible()
    assert selected().strip() == "Think", selected()
    shot(page, "copy-select.png")
    copy.tap()
    expect(choose).to_have_count(0)
    assert clipboard().strip() == "Think", clipboard()
    assert selected() == "", "the selection outlived the sheet"

    # Back leaves the text without leaving the room, and the next time starts with the actions.
    hold_message()
    sheet.get_by_role("button", name=re.compile("Select$")).click()
    expect(choose).to_be_visible()
    page.go_back()
    expect(choose).to_have_count(0)
    expect(message).to_be_visible()
    hold_message()
    expect(sheet.get_by_role("button", name="Copy text", exact=True)).to_be_visible()
    page.context.close()
    print("Message text: held without selecting, copied whole and in part.", flush=True)


def android_share_and_actions(browser):
    """Content shared from other apps, the launcher's shortcuts and a notification's actions,
    with fake bridges. The Kotlin side is only compiled in CI."""
    user, password = users[0]
    alice = api_login(user, password)
    bob = api_login(*users[1])
    rooms = {}
    for kind, state in (("plain", []), ("secret", [{
            "type": "m.room.encryption", "state_key": "",
            "content": {"algorithm": "m.megolm.v1.aes-sha2"}}])):
        room_id = api("/createRoom", alice["access_token"], {
            "name": f"{kind}-share-{stamp}", "preset": "private_chat",
            "invite": [bob["user_id"]], "initial_state": state,
        })["room_id"]
        api("/join/" + quote(room_id, safe=""), bob["access_token"], {})
        rooms[kind] = room_id

    def messages(kind):
        found = api(f"/rooms/{quote(rooms[kind], safe='')}/messages?dir=b&limit=30",
                    bob["access_token"])["chunk"]
        return [event for event in found if event["type"] in ("m.room.message", "m.room.encrypted")]

    def until(check, what):
        for _ in range(60):
            if check():
                return
            page.wait_for_timeout(250)
        raise AssertionError(what)

    page = new_page(browser, PHONE, touch=True, service_workers="block")
    page.add_init_script(FAKE_ANDROID_ACTIONS)
    login(page, user, password)
    posted = lambda key: page.evaluate("(key) => window.__posted[key]", key)

    posted_words = lambda: [m for m in posted("notifications") if m["type"] == "config"][-1]["words"]

    # The launcher gets the most recent conversations.
    def shortcuts():
        sent = [m for m in posted("ui") if m["type"] == "shortcuts"]
        return sent[-1]["rooms"] if sent else []
    until(lambda: {rooms["plain"], rooms["secret"]} <= {r["room"] for r in shortcuts()}, "shortcuts")
    assert 0 < len(shortcuts()) <= 4 and shortcuts()[0]["initial"].isupper(), shortcuts()

    # A link: nothing is sent until the person sends it from the composer.
    sheet = page.get_by_role("dialog", name="Share", exact=True)
    link = "A page\nhttps://example.org/some_long_path"
    page.evaluate("(text) => window.__share({ id: 1, text, room: null, files: [], contents: [] })", link)
    expect(sheet.get_by_text("https://example.org/some_long_path")).to_be_visible()

    def choose(kind, picture=None):
        sheet.get_by_role("searchbox", name="Search rooms and people").fill(f"{kind}-share-{stamp}")
        row = sheet.get_by_role("button", name=re.compile(f"{kind}-share-{stamp}"))
        expect(row).to_be_visible()
        if picture and os.environ.get("SHOTS"):
            page.screenshot(path=f"{os.environ['SHOTS']}/{picture}-search.png")
        row.click()

    if os.environ.get("SHOTS"):
        page.wait_for_timeout(400)
        page.screenshot(path=os.environ["SHOTS"] + "/share.png")
    choose("plain", "share")
    expect(sheet).to_have_count(0)
    composer = page.locator('[data-editable-name="RoomInput"]')
    expect(composer).to_contain_text("https://example.org/some_long_path", timeout=20000)
    assert posted("share")[-1] == {"type": "drop", "id": 1}, posted("share")
    assert not messages("plain"), "nothing is sent by itself"
    # A second one, for the open room, joins what is written there; back does not repeat it.
    page.evaluate("window.__share({ id: 2, text: 'second part', room: null, files: [], contents: [] })")
    choose("plain")
    expect(composer).to_contain_text("second part")
    expect(composer).to_contain_text("A page")
    page.get_by_role("button", name=re.compile("^send", re.I)).last.click()
    until(lambda: messages("plain"), "the shared text is sent")
    body = messages("plain")[0]["content"]["body"]
    assert body == link + "\nsecond part", body

    # Files, into an encrypted room. One is over the server's limit and stays out.
    page.evaluate("""() => window.__share({ id: 3, text: null, room: null,
      files: [{ name: 'notes.txt', mime: 'text/plain', size: -1 },
              { name: 'film.mp4', mime: 'video/mp4', size: 9e12 }],
      contents: [[btoa('abc'), btoa('def')], []] })""")
    expect(sheet.get_by_role("alert")).to_contain_text("Too large")
    if os.environ.get("SHOTS"):
        page.wait_for_timeout(400)
        page.screenshot(path=os.environ["SHOTS"] + "/share-files.png")
    choose("secret")
    expect(sheet).to_have_count(0)
    expect(page.get_by_text("notes.txt").first).to_be_visible(timeout=20000)
    assert not messages("secret"), "nothing is sent by itself"
    if os.environ.get("SHOTS"):
        page.screenshot(path=os.environ["SHOTS"] + "/share-composer.png")
    page.get_by_role("button", name=re.compile("^send", re.I)).last.click()
    until(lambda: messages("secret"), "the shared file is sent")
    assert messages("secret")[0]["type"] == "m.room.encrypted"

    # With only a file the server would refuse there is nowhere to send it.
    page.evaluate("""() => window.__share({ id: 9, text: null, room: null, contents: [[]],
      files: [{ name: 'film.mp4', mime: 'video/mp4', size: 9e12 }] })""")
    expect(sheet.get_by_role("alert")).to_contain_text("Too large")
    expect(sheet.get_by_role("searchbox")).to_have_count(0)

    # Closing the sheet forgets what was shared.
    page.evaluate("window.__share({ id: 4, text: 'never mind', room: null, files: [], contents: [] })")
    expect(sheet).to_be_visible()
    page.keyboard.press("Escape")
    expect(sheet).to_have_count(0)
    assert posted("share")[-1] == {"type": "drop", "id": 4}

    # Bob writes to the other room: the notification offers a reply, which goes to that room.
    def act(number, text):
        page.evaluate("""(detail) => window.dispatchEvent(
          new CustomEvent('rimpo-notification-action', { detail }))""",
                      {"id": number, "room": rooms["plain"], "text": text})
        done = lambda: [m for m in posted("notifications")
                        if m["type"] == "actionDone" and m["id"] == number]
        until(done, f"action {number} is answered")
        return done()[0]["ok"]

    def bob_says(body, relation=None):
        content = {"msgtype": "m.text", "body": body}
        if relation:
            content["m.relates_to"] = relation
        return api(f"/rooms/{quote(rooms['plain'], safe='')}/send/m.room.message/{uuid.uuid4().hex}",
                   bob["access_token"], content, method="PUT")["event_id"]

    def notified(body):
        return [m for m in posted("notifications") if m["type"] == "message" and m["body"] == body]

    root = bob_says(f"{user}: lunch?")
    until(lambda: notified(f"{user}: lunch?"), "a notification")
    note = notified(f"{user}: lunch?")[0]
    assert note["canReply"] and posted_words()["reply"] == "Reply", note
    assert posted_words()["read"] == "Mark as read" and posted_words()["replyFailed"], note
    assert act(1, "in five minutes") is True
    last = messages("plain")[0]
    assert last["content"]["body"] == "in five minutes", last
    assert "m.relates_to" not in last["content"], last
    # A message in a thread is answered in the thread.
    bob_says(f"{user}: or later?", {"rel_type": "m.thread", "event_id": root})
    until(lambda: notified(f"{user}: or later?"), "a thread notification")
    assert act(2, "later") is True
    relation = messages("plain")[0]["content"]["m.relates_to"]
    assert (relation["rel_type"], relation["event_id"]) == ("m.thread", root), relation
    bob_says(f"{user}: ok")
    until(lambda: notified(f"{user}: ok"), "another notification")
    assert act(3, None) is True

    # A reply the server refuses is reported, and stays in the conversation as not sent.
    page.context.route(re.compile("/send/m.room.message/"), lambda route: route.fulfill(
        status=403, json={"errcode": "M_FORBIDDEN", "error": "no"}))
    assert act(4, "never arrives") is False
    page.context.unroute(re.compile("/send/m.room.message/"))

    # A reply typed when the app was closed waits in that room's composer.
    page.evaluate("""(room) => {
      window.__share({ id: 5, text: 'typed on the lock screen', room, files: [], contents: [] });
      window.dispatchEvent(new CustomEvent('rimpo-open-room', { detail: room }));
    }""", rooms["plain"])
    expect(composer).to_contain_text("typed on the lock screen", timeout=20000)
    expect(page.get_by_text("never arrives").first).to_be_visible()
    expect(sheet).to_have_count(0)

    # Forwarding a message chooses from the same list of rooms.
    before = len(messages("secret"))
    message = page.locator("[data-message-id]", has_text="in five minutes").first
    # The room may still be sliding in; a press measured now would land somewhere else.
    expect(page.locator("[data-phone-screen-ghost]")).to_have_count(0)
    message.scroll_into_view_if_needed()
    page.wait_for_timeout(500)
    long_press(page, message)
    page.get_by_role("button", name="Forward", exact=True).click()
    forward = page.get_by_role("dialog", name="Forward message")
    forward.get_by_role("textbox", name="Search rooms and people").fill(f"secret-share-{stamp}")
    forward.get_by_role("radio").click()
    if os.environ.get("SHOTS"):
        page.screenshot(path=os.environ["SHOTS"] + "/forward.png")
    forward.get_by_role("button", name="Forward", exact=True).click()
    expect(forward).to_have_count(0)
    until(lambda: len(messages("secret")) == before + 1, "the message is forwarded")
    page.context.close()
    print("Android: shared text and files, launcher shortcuts, and a notification's reply and "
          "mark as read verified with fake bridges.", flush=True)


def csv_preview(browser):
    """A CSV file opens as a table, on this device alone: semicolons, decimal commas and
    Windows-1252, as Excel writes them in Brazil. Plain and encrypted rooms, phone and desktop,
    under the desktop app's content policy."""
    (user, password), (other, other_password) = users
    alice, bob = api_login(user, password), api_login(other, other_password)
    policy = json.load(open(os.path.join(os.path.dirname(__file__),
                                         "../src-tauri/tauri.conf.json")))
    policy = policy["app"]["security"]["csp"]
    for name in ("connect-src", "img-src"):
        policy[name] += " " + hs  # the test server has no TLS
    policy = "; ".join(f"{name} {value}" for name, value in policy.items())
    note = "Entrega até sexta;\n\"urgente\" <b>não</b> https://example.org " + "Conferir a nota. " * 18 + "Fim."
    lines = ["Cidade;Preço;Obs" + "".join(f";Mês {n}" for n in range(1, 31))]
    for n in range(1, 401):
        text = '"' + note.replace('"', '""') + '"' if n == 1 else f"nota {n}"
        lines.append(f"São Paulo {n};{n}.234,50;{text}" + f";{n}" * 30)
    sales = "\r\n".join(lines).encode("cp1252")

    for encrypted in (False, True):
        tag = "e2ee" if encrypted else "plain"
        room = send_status_room(alice, bob, encrypted)
        page = new_page(browser, PHONE, touch=True)

        blocked = []
        page.on("console", lambda message: blocked.append(message.text)
                if "Content Security Policy" in message.text else None)
        login(page, user, password)
        page.goto(f"{web}/home/{room}/")
        page.evaluate("""(policy) => {
          const meta = document.createElement('meta');
          meta.httpEquiv = 'Content-Security-Policy';
          meta.content = policy;
          document.head.append(meta);
        }""", policy)
        composer = page.locator("[data-phone-composer]")
        expect(composer.locator("[contenteditable=true]")).to_be_visible(timeout=30000)
        composer.get_by_role("button", name="Attach", exact=True).click()
        with page.expect_file_chooser() as chooser:
            page.get_by_role("button", name="File", exact=True).click()
        chooser.value.set_files({"name": "vendas.csv", "buffer": sales,
                                 "mimeType": "application/vnd.ms-excel"})
        composer.get_by_role("button", name="Send", exact=True).click()
        message = page.locator("[data-message-id]", has_text="vendas.csv")
        expect(message.get_by_text("csv", exact=True)).to_be_visible(timeout=30000)
        open_file = message.get_by_role("button", name="Open", exact=True)
        expect(open_file).to_be_visible(timeout=30000)
        expect(message.locator("[data-send-status]")).to_have_count(0, timeout=30000)

        for viewport in (PHONE, DESKTOP):
            phone = viewport is PHONE
            kind = f"{tag}_{'phone' if phone else 'desktop'}"
            page.set_viewport_size(viewport)
            expect(open_file).to_be_visible(timeout=30000)
            asked = []
            listen = lambda request: asked.append(
                (request.url, request.post_data_buffer or b""))
            page.on("request", listen)
            open_file.click()
            viewer = page.get_by_role("dialog", name="vendas.csv")
            grid = viewer.get_by_role("grid", name="vendas.csv")
            expect(grid).to_be_visible(timeout=30000)
            expect(grid).to_have_attribute("aria-rowcount", "401")
            expect(grid).to_have_attribute("aria-colcount", "34")
            expect(viewer.get_by_text("400 rows · 33 columns")).to_be_visible()
            header = grid.get_by_role("columnheader", name="Cidade", exact=True)
            first = grid.get_by_role("gridcell", name="São Paulo 1", exact=True)
            expect(header).to_be_visible()
            price = grid.get_by_role("gridcell", name="1.234,50", exact=True)
            assert price.evaluate("""(el) => el.getBoundingClientRect().right
              - el.firstChild.getBoundingClientRect().right""") < 16, "numbers go to the right"
            assert grid.get_by_role("row").count() < 60, "rows out of view are in the page"
            assert grid.locator("a, b").count() == 0, "cell text became markup"
            wait_settled(viewer)
            shot(page, f"csv_{kind}.png")
            if phone:
                box = viewer.bounding_box()
                assert (box["width"], box["height"]) == (390, 844), box
                assert first.bounding_box()["height"] >= 48

            # The header and the first column stay while the rest scrolls.
            left, top = first.bounding_box()["x"], header.bounding_box()["y"]
            grid.evaluate("(el) => el.scrollTo(900, 6000)")
            expect(first).to_have_count(0)
            pinned = grid.locator("[role=gridcell][aria-colindex='2']").nth(12)
            expect(pinned).to_be_visible()
            assert abs(pinned.bounding_box()["x"] - left) < 1
            assert abs(header.bounding_box()["y"] - top) < 1
            shot(page, f"csv_{kind}_scrolled.png")

            # Keys move through the cells and keep the chosen one clear of what stays.
            grid.focus()
            page.keyboard.press("Control+End")
            active = grid.locator("[aria-selected=true]")
            expect(active).to_have_attribute("aria-colindex", "34")
            expect(grid).to_have_attribute("aria-activedescendant", active.get_attribute("id"))
            expect(viewer.get_by_text("Row 401 · Mês 30")).to_be_visible()
            page.keyboard.press("Home")
            page.keyboard.press("PageUp")
            page.keyboard.press("ArrowRight")
            wait_settled(active)
            place, area = active.bounding_box(), grid.bounding_box()
            head = header.bounding_box()
            assert place["y"] >= head["y"] + head["height"] - 1, (place, head)
            assert place["y"] + place["height"] <= area["y"] + area["height"] + 1
            assert place["x"] >= head["x"] + head["width"] - 1, (place, head)

            # A long value is cut in its cell and whole under the table.
            page.keyboard.press("Control+Home")
            page.keyboard.press("ArrowDown")
            page.keyboard.press("ArrowRight")
            page.keyboard.press("ArrowRight")
            assert viewer.locator("[data-csv-cell-text]").inner_text() == note
            shot(page, f"csv_{kind}_cell.png")
            page.keyboard.press("Escape")
            expect(viewer.locator("[data-csv-cell-text]")).to_have_count(0)
            expect(grid).to_be_visible()

            # The bar with the cell's text doesn't cover the row that opened it.
            low = grid.bounding_box()
            page.mouse.click(low["x"] + 90, low["y"] + low["height"] - 30)
            expect(viewer.locator("[data-csv-cell-text]")).to_be_visible()
            page.wait_for_timeout(300)
            place, area = active.bounding_box(), grid.bounding_box()
            assert place["y"] + place["height"] <= area["y"] + area["height"] + 1, (place, area)

            search = viewer.get_by_role("searchbox", name="Search in the table")
            search.fill("PAULO 39")
            expect(viewer.get_by_text("1 of 11", exact=True)).to_be_visible(timeout=5000)
            search.press("Enter")
            expect(viewer.get_by_text("2 of 11", exact=True)).to_be_visible()
            expect(active).to_have_text("São Paulo 390")
            shot(page, f"csv_{kind}_search.png")
            search.fill("nothing here")
            expect(viewer.get_by_text("No matches")).to_be_visible(timeout=5000)

            viewer.get_by_role("button", name="Plain text").click()
            expect(viewer.locator("pre")).to_contain_text("Cidade;Preço;Obs")
            shot(page, f"csv_{kind}_text.png")
            viewer.get_by_role("button", name="Table", exact=True).click()
            expect(grid).to_be_visible()
            with page.expect_download() as download:
                viewer.get_by_role("button", name="Download").click()
            assert open(download.value.path(), "rb").read() == sales
            page.remove_listener("request", listen)
            # The app's own traffic (sync, keys) goes on; the file goes nowhere.
            sent = [url for url, body in asked if not url.startswith((web, hs, "blob:", "data:"))
                    or "/media/v3/upload" in url or b"Paulo" in body or b"Paulo" in url.encode()]
            assert sent == [], f"opening the table sent something: {sent}"
            if phone:  # The system's back closes the chosen cell, then the viewer.
                grid.get_by_role("gridcell").first.click()
                expect(viewer.locator("[data-csv-cell-text]")).to_be_visible()
                page.go_back()
                expect(viewer.locator("[data-csv-cell-text]")).to_have_count(0)
                expect(viewer).to_be_visible()
                page.go_back()
            else:
                grid.focus()
                page.keyboard.press("Escape")
            expect(viewer).to_have_count(0)
            expect(message).to_be_visible()
        assert blocked == [], blocked

        if not encrypted:
            # What can't be shown says so, and the file can still be downloaded.
            rows = "a,b\n" + "".join(f"{n},x\n" for n in range(60000))
            uri = upload_png(alice["access_token"], rows.encode())
            for name, size, data in (("cut.csv", len(rows), None), ("huge.csv", 40_000_000, None),
                                     ("fake.csv", 9, b"PK\x03\x04\x00\x00"), ("void.csv", 0, b" ")):
                content = {"msgtype": "m.file", "body": name,
                           "url": upload_png(alice["access_token"], data) if data else uri,
                           "info": {"mimetype": "text/csv", "size": size}}
                api(f"/rooms/{room}/send/m.room.message/{uuid.uuid4().hex}",
                    alice["access_token"], content, method="PUT")
            for name, text in (("cut.csv", "Showing the first 50,000 of 60,000 rows."),
                               ("huge.csv", "This file is larger than 10 MB"),
                               ("fake.csv", "This file has no text to show as a table."),
                               ("void.csv", "This file is empty.")):
                page.locator("[data-message-id]", has_text=name).get_by_role(
                    "button", name="Open", exact=True).click(timeout=30000)
                viewer = page.get_by_role("dialog", name=name)
                expect(viewer.get_by_text(text)).to_be_visible(timeout=30000)
                if name != "void.csv":
                    expect(viewer.get_by_role("button", name="Download")).to_be_enabled()
                shot(page, f"csv_{name}.png")
                viewer.get_by_role("button", name="Back").click()
                expect(viewer).to_have_count(0)
        page.context.close()
        print(f"CSV preview ({tag}): table, scrolling, keys, search, text and download on phone "
              "and desktop, nothing sent.", flush=True)


def work_notice_cards(browser):
    """Pull requests, builds and pushes from a bridge the room trusts, as cards.

    Bob plays Hookshot: his notices carry the bridge's keys and the webhook bodies it passes on.
    Nothing is drawn until Alice, the room's administrator, trusts his account in the room's
    settings, on the phone and then on the desktop. The same content from anyone else stays text,
    even from her, and so does what is malformed.
    """
    (user, password), (other, other_password) = users
    alice, bob = api_login(user, password), api_login(other, other_password)
    token = alice["access_token"]
    room_id = api("/createRoom", token, {
        "name": f"Website {stamp}", "preset": "private_chat", "invite": [bob["user_id"]],
    })["room_id"]
    room = quote(room_id, safe="")
    api(f"/join/{room}", bob["access_token"], {})
    api(f"/rooms/{room}/state/m.room.member/{quote(bob['user_id'], safe='')}",
        bob["access_token"], {"membership": "join", "displayname": "Hookshot"}, method="PUT")

    repo = "acme/website"
    base = f"https://github.com/{repo}"
    repository = {"id": 1, "full_name": repo, "html_url": base}
    keys = "uk.half-shot.matrix-hookshot.github"
    sent = 0

    def send(who, body, extra):
        nonlocal sent
        sent += 1
        api(f"/rooms/{room}/send/m.room.message/{stamp}-work-{sent}", who["access_token"],
            {"msgtype": "m.notice", "body": body, **extra}, method="PUT")

    def hook(data):
        return {"uk.half-shot.hookshot.webhook_data": {"repository": repository,
                                                       "sender": {"login": "marina-costa"}, **data}}

    def pull(number, title, action="opened", **change):
        return hook({"action": action, "pull_request": {
            "html_url": f"{base}/pull/{number}", "number": number, "title": title,
            "state": "open", "draft": False, "merged": False,
            "head": {"ref": "fix/checkout-address"},
            "labels": [{"name": "checkout"}, {"name": "bug"}],
            "additions": 1248, "deletions": 37, **change}})

    def run(conclusion):
        return hook({"action": "completed", "workflow": {"name": "Build"}, "workflow_run": {
            "display_title": "Keep the address when the payment fails", "run_number": 163,
            "head_branch": "fix/checkout-address", "status": "completed",
            "conclusion": conclusion, "html_url": f"{base}/actions/runs/163"}})

    title = "Keep the address when the payment fails"
    send(bob, "opened #41", pull(41, title))
    send(bob, "Build failed", run("failure"))
    send(bob, "Build passed", run("success"))
    send(bob, "merged #41", pull(41, title, "closed", state="closed", merged=True))
    send(bob, "Rui Alves opened a new issue #42: Postcode is not checked", {
        "external_url": f"{base}/issues/42",
        f"{keys}.repo": {"id": 1, "name": repo, "url": base},
        f"{keys}.issue": {"id": 2, "number": 42, "title": "Postcode is not checked",
                          "url": f"{base}/issues/42"}})
    send(alice, "a member's own notice", pull(43, "Not from the bridge"))
    send(bob, "a link that is not http", pull(44, "Bad link", html_url="javascript:alert(1)"))
    send(bob, "a body with the wrong shape", hook({"pull_request": ["x"], "action": "opened"}))

    def cards(page):
        return page.locator("[data-work-notice]")

    def trusted_accounts():
        return api(f"/rooms/{room}/state/com.rimpo.work_sources/", token)["accounts"]

    page = new_page(browser, PHONE, touch=True)
    login(page, user, password)
    page.goto(f"{web}/home/{room}/")
    expect(page.get_by_text("a body with the wrong shape")).to_be_visible(timeout=60000)
    expect(page.get_by_text("opened #41")).to_be_visible()
    expect(cards(page)).to_have_count(0)

    # The administrator trusts the bridge from the room's settings.
    page.get_by_role("button", name="More options", exact=True).click()
    page.get_by_role("dialog").get_by_role("button", name="Room info", exact=True).click()
    page.get_by_role("button", name=re.compile("^Room settings")).click()
    row = page.get_by_role("button", name=re.compile("^Trusted accounts"))
    row.scroll_into_view_if_needed()
    shot(page, "work-sources-row.png")
    row.click()
    sheet = page.get_by_role("dialog", name="Trusted accounts")
    trust = sheet.get_by_role("button", name=re.compile("Hookshot.*Trust"))
    expect(trust).to_be_visible()
    wait_settled(sheet)
    shot(page, "work-sources-sheet.png")
    assert_touch_target(page, trust)
    trust.click()
    expect(sheet.get_by_role("button", name=re.compile("Hookshot.*Remove"))).to_be_visible(
        timeout=30000)
    assert trusted_accounts() == [bob["user_id"]]
    shot(page, "work-sources-trusted.png")

    page.goto(f"{web}/home/{room}/")
    expect(cards(page)).to_have_count(5, timeout=60000)
    kinds = [card.get_attribute("data-work-notice") for card in cards(page).all()]
    assert kinds == ["pull_request", "build", "build", "pull_request", "issue"], kinds
    for index, words in enumerate(("Open", "Failed", "Passed", "Merged")):
        expect(cards(page).nth(index)).to_contain_text(words)
        expect(cards(page).nth(index)).to_contain_text("by marina-costa")
    # A card that says it all takes the text's place; the other stays under it.
    expect(page.get_by_text("opened #41")).to_have_count(0)
    expect(page.get_by_text("Rui Alves opened a new issue #42")).to_be_visible()
    expect(page.get_by_text("Postcode is not checked")).to_have_count(1)
    for text in ("a member's own notice", "a link that is not http", "a body with the wrong shape"):
        expect(page.get_by_text(text)).to_be_visible()
    link = cards(page).first.get_by_role("link", name="Open on github.com")
    expect(link).to_have_attribute("href", f"{base}/pull/41")
    assert_touch_target(page, cards(page).nth(3).get_by_role("link"))
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    shots_light_and_dark(page, "work-notices")

    # The bridge can't name itself: the room's levels refuse it.
    try:
        api(f"/rooms/{room}/state/com.rimpo.work_sources/", bob["access_token"],
            {"version": 1, "accounts": [bob["user_id"]]}, method="PUT")
        raise AssertionError("a member without the power level changed the trusted accounts")
    except urllib.error.HTTPError as refused:
        assert refused.code == 403, refused.code

    # Desktop: the same cards, and the trust is taken back from the room's settings.
    desktop = new_page(browser, DESKTOP)
    login(desktop, user, password)
    desktop.goto(f"{web}/home/{room}/")
    # The timeline draws what is on the screen; the oldest may be above it.
    expect(cards(desktop).last).to_be_visible(timeout=60000)
    expect(cards(desktop).filter(has_text="Merged")).to_be_visible()
    shots_light_and_dark(desktop, "work-notices-desktop")
    desktop.get_by_role("button", name="More options", exact=True).last.click()
    desktop.get_by_role("button", name="Room settings", exact=True).click()
    remove = desktop.get_by_role("button", name="Remove Hookshot", exact=True)
    remove.scroll_into_view_if_needed()
    shots_light_and_dark(desktop, "work-sources-desktop")
    remove.click()
    expect(desktop.get_by_role("button", name="Trust Hookshot", exact=True)).to_be_visible(
        timeout=30000)
    assert trusted_accounts() == []
    expect(cards(page)).to_have_count(0, timeout=30000)
    expect(page.get_by_text("opened #41")).to_be_visible()
    desktop.context.close()
    page.context.close()
    print("PASS: work notices are cards only from an account an administrator trusts; phone and "
          "desktop, malformed content and refusals verified.")


def outside_events(browser):
    """An administrator gives an outside service a webhook, and its events show as cards.

    The Gateway is simulated: gateway/tests/test_webhooks.py covers its rules. Bob plays the
    agent's account, and posts what the Gateway would. His events stay text until Alice, who runs
    the room, trusts his account from the webhook itself, and so does what is malformed or comes
    from anyone else.
    """
    (user, password), (other, other_password) = users
    alice, bob = api_login(user, password), api_login(other, other_password)
    rooms = {}
    for name, state in ((f"Operations {stamp}", []), (f"Vault {stamp}", [
            {"type": "m.room.encryption", "state_key": "",
             "content": {"algorithm": "m.megolm.v1.aes-sha2"}}])):
        rooms[name] = api("/createRoom", alice["access_token"], {
            "name": name, "preset": "private_chat", "invite": [bob["user_id"]],
            "initial_state": state})["room_id"]
        api(f"/join/{quote(rooms[name], safe='')}", bob["access_token"], {})
    room_name = f"Operations {stamp}"
    room_id = rooms[room_name]
    room = quote(room_id, safe="")
    api(f"/rooms/{room}/state/m.room.member/{quote(bob['user_id'], safe='')}",
        bob["access_token"], {"membership": "join", "displayname": "Sentinel"}, method="PUT")
    sent = 0

    def post(who, body, event):
        nonlocal sent
        sent += 1
        api(f"/rooms/{room}/send/m.room.message/{stamp}-event-{sent}", who["access_token"],
            {"msgtype": "m.notice", "body": body, "m.mentions": {}, "com.rimpo.event": event},
            method="PUT")

    refused = {"version": 1, "source": "Billing", "title": "Northwind’s card was declined",
               "status": "failed",
               "facts": [{"label": "Invoice", "value": "INV-2041"},
                         {"label": "Amount", "value": "€ 1,240.00"},
                         {"label": "Next attempt", "value": "Friday"}],
               "link": "https://pay.example.org/invoices/2041", "time": "2026-12-22T09:30:00Z"}
    post(bob, "a refused payment", refused)
    post(bob, "a new lead", {"version": 1, "source": "Contact form",
                             "title": "Clara Nunes asked for a proposal for 40 seats"})
    post(bob, "a finished backup", {"version": 1, "source": "Backups", "status": "done",
                                    "title": "Nightly backup finished",
                                    "facts": [{"label": "Size", "value": "18.4 GB"}]})
    post(alice, "a member's own event", refused)
    post(bob, "an event with a script link", {**refused, "link": "javascript:alert(1)"})
    post(bob, "an event with reversed text", {**refused, "title": "invoice\u202efdp.exe"})
    post(bob, "an event from the future", {**refused, "version": 2})

    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    agent = {"id": "sentinel", "matrix_user_id": bob["user_id"], "name": "Sentinel",
             "description": "", "system_prompt": "You watch over operations.",
             "model": "test/model", "provider": "openrouter", "temperature": 0.4,
             "max_tokens": 512, "daily_request_limit": 20, "enabled": True,
             "rooms": {room_id: {"share_with_provider": "openrouter",
                                 "allowed_senders": [alice["user_id"]]}}}

    def cards(page):
        return page.locator("[data-event-notice]")

    for viewport in (PHONE, DESKTOP):
        phone = viewport is PHONE
        kind = "phone" if phone else "desktop"
        api(f"/rooms/{room}/state/com.rimpo.work_sources/", alice["access_token"],
            {"version": 1, "accounts": []}, method="PUT")
        webhooks, gate = [], {"configured": False, "posts": [], "secrets": 0}

        def with_secret(webhook):
            gate["secrets"] += 1
            return {**webhook, "secret": f"whsec_{'c2VjcmV0' * 4}{gate['secrets']:04d}{'QUJD' * 2}"}

        def gateway(route):
            request = route.request
            path = unquote(request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0])
            if path == "/agents":
                route.fulfill(json=[agent])
            elif path.startswith("/webhooks") and not gate["configured"]:
                route.fulfill(status=404, json={"detail": "webhooks are not configured"})
            elif path == "/webhooks" and request.method == "GET":
                route.fulfill(json=webhooks)
            elif path == "/webhooks":
                body = request.post_data_json
                gate["posts"].append(body)
                if len(gate["posts"]) == 1:
                    route.fulfill(status=422, json={"detail": "room_not_joined"})
                    return
                webhooks.append({
                    **body, "id": "5f" * 16, "created_at": "2026-12-22T09:00:00Z",
                    "address": f"https://chat.example.org/rimpo-gateway/v1/hooks/{'5f' * 16}",
                    "created_by": alice["user_id"], "previous_secret_until": None,
                    "last_event_at": None, "problem": None, "secret_ready": True})
                route.fulfill(status=201, json=with_secret(webhooks[0]))
            elif path.endswith("/rotate"):
                body = request.post_data_json
                gate["posts"].append(body)
                webhooks[0].update(previous_secret_until="2026-12-22T10:30:00Z",
                                   problem="room_encrypted")
                route.fulfill(json=with_secret(webhooks[0]))
            elif request.method == "DELETE":
                webhooks.clear()
                route.fulfill(status=204, body="")
            elif path in ("/directory/agents", "/approvals") or path.endswith("/executions"):
                route.fulfill(json=[])
            else:
                route.fulfill(status=404, body="")

        page = new_page(browser, viewport, client_config=config, touch=phone)
        page.context.route("**/rimpo-gateway/**", gateway)
        login(page, user, password)

        def open_agent():
            page.goto(web + ("/agents-manage/sentinel/" if phone else "/agents/"))
            if not phone:
                page.get_by_role("button", name="Manage agents").click(timeout=60000)
                page.get_by_role("button", name="Open: Sentinel").click(timeout=30000)
            expect(page.get_by_role("heading", name="Sentinel", exact=True)).to_be_visible(
                timeout=60000)

        def choose(what, option):
            dialog = page.get_by_role("dialog", name="New webhook")
            dialog.get_by_role("button", name=re.compile("^" + what)).click()
            if phone:
                sheet = page.get_by_role("dialog", name=what)
                expect(sheet.get_by_role("radio", name=re.compile(f"Vault {stamp}"))
                       ).to_have_count(0)
                sheet.get_by_role("radio", name=re.compile("^" + option)).click()
                expect(sheet).to_have_count(0)
            else:
                page.get_by_role("menuitemradio", name=re.compile("^" + option)).click()

        # Untrusted: every event is its text.
        page.goto(f"{web}/home/{room}/")
        expect(page.get_by_text("an event from the future")).to_be_visible(timeout=60000)
        expect(cards(page)).to_have_count(0)

        # A Gateway without webhooks doesn't offer them.
        open_agent()
        expect(page.get_by_text("What the agent is and how it should answer.")).to_be_visible()
        expect(page.get_by_text("Webhooks", exact=True)).to_have_count(0)
        gate["configured"] = True
        open_agent()
        create = page.get_by_role("button", name="New webhook", exact=True)
        create.scroll_into_view_if_needed(timeout=30000)
        shot(page, f"webhooks-empty-{kind}.png")

        create.click()
        form = page.get_by_role("dialog", name="New webhook")
        form.get_by_role("button", name="Create", exact=True).click()
        expect(form.get_by_role("alert")).to_contain_text("Fill in every field")
        assert gate["posts"] == []
        form.get_by_label("Name", exact=True).fill("Billing")
        choose("What it does", "Posts a card and starts the agent")
        choose("Room", f"#{room_name}")
        form.get_by_label("What the agent should do", exact=True).fill(
            "Say why the payment failed and what to do next.")
        wait_settled(form)
        shots_light_and_dark(page, f"webhooks-form-{kind}")
        # What the Gateway refuses is said in words, and nothing typed is lost.
        form.get_by_role("button", name="Create", exact=True).click()
        expect(form.get_by_role("alert")).to_contain_text("The agent isn’t in the room")
        form.get_by_role("button", name="Create", exact=True).click()
        issued = page.get_by_role("dialog", name="Set up the service")
        expect(issued).to_contain_text("whsec_")
        assert gate["posts"][1] == {
            "name": "Billing", "room_id": room_id, "agent_id": "sentinel",
            "does": "post_and_start",
            "instructions": "Say why the payment failed and what to do next."}, gate["posts"]
        secret = with_secret(webhooks[0])["secret"].replace("0002", "0001")
        expect(issued).to_contain_text(secret)
        wait_settled(issued)
        shots_light_and_dark(page, f"webhooks-secret-{kind}")
        copy = issued.get_by_role("button", name="Copy secret", exact=True)
        if phone:
            assert_touch_target(page, copy)
        page.context.grant_permissions(["clipboard-read", "clipboard-write"])
        copy.click()
        expect(issued).to_contain_text("Copied")
        assert page.evaluate("navigator.clipboard.readText()") == secret
        issued.get_by_role("button", name="Done", exact=True).click()
        expect(issued).to_have_count(0)
        # Shown once: neither on the screen nor kept by the app.
        expect(page.get_by_text(secret)).to_have_count(0)
        assert "whsec_" not in page.evaluate(
            "JSON.stringify([{...localStorage}, {...sessionStorage}, location.href])")

        # The webhook says that the room shows its events as text, and changes it.
        row = page.get_by_role("button", name=re.compile("^Billing"))
        row.scroll_into_view_if_needed()
        shot(page, f"webhooks-list-{kind}.png")
        row.click()
        details = page.get_by_role("dialog", name="Billing")
        expect(details).to_contain_text("No events yet")
        wait_settled(details)
        shots_light_and_dark(page, f"webhooks-details-{kind}")
        details.get_by_role("button", name="Show as cards", exact=True).click()
        expect(details.get_by_text("doesn’t trust")).to_have_count(0, timeout=30000)
        assert api(f"/rooms/{room}/state/com.rimpo.work_sources/", alice["access_token"]
                   )["accounts"] == [bob["user_id"]]

        details.get_by_role("button", name="New secret", exact=True).click()
        ask = page.get_by_role("dialog", name="New secret", exact=True)
        keep = ask.get_by_role("switch", name=re.compile("^Keep the current one"))
        expect(keep).to_have_attribute("aria-checked", "true")
        keep.click()
        wait_settled(ask)
        shot(page, f"webhooks-rotate-{kind}.png")
        ask.get_by_role("button", name="Create secret", exact=True).click()
        expect(issued).to_contain_text("whsec_")
        assert gate["posts"][-1] == {"keep_previous": False}, gate["posts"]
        issued.get_by_role("button", name="Done", exact=True).click()
        expect(issued).to_have_count(0)
        if not phone:
            expect(page.get_by_text("The last event was refused")).to_be_visible()
            row.click()
        expect(details).to_contain_text("The room is encrypted.")
        wait_settled(details)
        shot(page, f"webhooks-problem-{kind}.png")

        details.get_by_role("button", name="Revoke", exact=True).click()
        ask = page.get_by_role("dialog", name="Revoke Billing?")
        assert webhooks
        ask.get_by_role("button", name="Revoke", exact=True).click()
        expect(ask).to_have_count(0)
        expect(row).to_have_count(0)
        assert webhooks == []

        # Trusted: cards for what is valid, and text for the rest.
        page.goto(f"{web}/home/{room}/")
        expect(cards(page)).to_have_count(3, timeout=60000)
        first = cards(page).first
        for text in ("Failed", "Billing", "Northwind’s card was declined", "INV-2041", "2026"):
            expect(first).to_contain_text(text)
        expect(first.get_by_role("link", name="Open on pay.example.org")).to_have_attribute(
            "href", refused["link"])
        expect(page.get_by_text("a refused payment")).to_have_count(0)
        for text in ("a member's own event", "an event with a script link",
                     "an event with reversed text", "an event from the future"):
            expect(page.get_by_text(text)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        first.scroll_into_view_if_needed()
        shots_light_and_dark(page, f"event-cards-{kind}")
        if phone:
            assert_touch_target(page, first.get_by_role("link"))
        page.context.close()

    for each in rooms.values():
        for who in (bob, alice):
            leave_and_forget(who, each)
    print("PASS: webhooks are created, rotated and revoked, their secret is shown once, and "
          "events are cards only from a trusted account and only when valid; phone and desktop.")


def agent_schedules(browser):
    """An administrator makes an agent write, and collect a standup, on a schedule.

    The Gateway is simulated: gateway/tests/test_schedules.py covers its rules. Bob plays the
    agent's account, so Alice is the only one in the room who can be asked.
    """
    (user, password), (other, other_password) = users
    alice, bob = api_login(user, password), api_login(other, other_password)
    rooms = {}
    for name, state in ((f"Product {stamp}", []), (f"Vault {stamp}", [
            {"type": "m.room.encryption", "state_key": "",
             "content": {"algorithm": "m.megolm.v1.aes-sha2"}}])):
        rooms[name] = api("/createRoom", alice["access_token"], {
            "name": name, "preset": "private_chat", "invite": [bob["user_id"]],
            "initial_state": state})["room_id"]
        api(f"/join/{quote(rooms[name], safe='')}", bob["access_token"], {})
    room_name = f"Product {stamp}"
    room_id = rooms[room_name]
    room = quote(room_id, safe="")
    for who, name in ((alice, "Clara Nunes"), (bob, "Scribe")):
        api(f"/rooms/{room}/state/m.room.member/{quote(who['user_id'], safe='')}",
            who["access_token"], {"membership": "join", "displayname": name}, method="PUT")

    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    access = {"share_with_provider": "openrouter", "allowed_senders": [alice["user_id"]]}
    agent = {"id": "scribe", "matrix_user_id": bob["user_id"], "name": "Scribe",
             "description": "", "system_prompt": "You help the product team.",
             "model": "test/model", "provider": "openrouter", "temperature": 0.4,
             "max_tokens": 512, "daily_request_limit": 20, "enabled": True,
             "rooms": {each: access for each in rooms.values()}}
    question = "What did you finish, and what comes next?"

    for viewport in (PHONE, DESKTOP):
        phone = viewport is PHONE
        kind = "phone" if phone else "desktop"
        schedules, gate = [], {"configured": False, "posts": [], "resumed": 0}

        def gateway(route):
            request = route.request
            path = unquote(request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0])
            if path == "/agents":
                route.fulfill(json=[agent])
            elif path.startswith("/schedules") and not gate["configured"]:
                route.fulfill(status=404, json={"detail": "Not Found"})
            elif path == "/schedules" and request.method == "GET":
                route.fulfill(json=schedules)
            elif path == "/schedules":
                body = request.post_data_json
                gate["posts"].append(body)
                if len(gate["posts"]) == 1:
                    route.fulfill(status=422, json={"detail": "room_not_joined"})
                    return
                schedules.append({
                    **body, "id": f"{len(gate['posts'])}f" * 16,
                    "created_at": "2026-12-22T09:00:00Z", "created_by": alice["user_id"],
                    "next_at": "2026-12-23T12:00:00Z", "last_run_at": None, "problem": None,
                    "failures": 0, "paused_at": None})
                route.fulfill(status=201, json=schedules[-1])
            elif path.endswith("/resume"):
                gate["resumed"] += 1
                if gate["resumed"] == 1:
                    route.fulfill(status=422, json={"detail": "provider_unavailable"})
                    return
                schedules[0].update(problem=None, failures=0, paused_at=None)
                route.fulfill(json=schedules[0])
            elif request.method == "DELETE":
                schedules[:] = [each for each in schedules if each["id"] not in path]
                route.fulfill(status=204, body="")
            elif path in ("/directory/agents", "/approvals") or path.endswith("/executions"):
                route.fulfill(json=[])
            else:
                route.fulfill(status=404, body="")

        page = new_page(browser, viewport, client_config=config, touch=phone)
        page.context.route("**/rimpo-gateway/**", gateway)
        login(page, user, password)

        def open_agent():
            page.goto(web + ("/agents-manage/scribe/" if phone else "/agents/"))
            if not phone:
                page.get_by_role("button", name="Manage agents").click(timeout=60000)
                page.get_by_role("button", name="Open: Scribe").click(timeout=30000)
            expect(page.get_by_role("heading", name="Scribe", exact=True)).to_be_visible(
                timeout=60000)

        form = page.get_by_role("dialog", name="New schedule")

        def choose(what, option):
            form.get_by_role("button", name=re.compile("^" + what)).click()
            if phone:
                sheet = page.get_by_role("dialog", name=what)
                # Schedules don't work in encrypted rooms, so none is offered.
                expect(sheet.get_by_role("radio", name=re.compile(f"Vault {stamp}"))
                       ).to_have_count(0)
                sheet.get_by_role("radio", name=re.compile("^" + option)).click()
                expect(sheet).to_have_count(0)
            else:
                expect(page.get_by_role("menuitemradio", name=re.compile(f"Vault {stamp}"))
                       ).to_have_count(0)
                page.get_by_role("menuitemradio", name=re.compile("^" + option)).click()

        # A Gateway without schedules doesn't offer them.
        open_agent()
        expect(page.get_by_text("What the agent is and how it should answer.")).to_be_visible()
        expect(page.get_by_text("Schedules", exact=True)).to_have_count(0)
        gate["configured"] = True
        open_agent()
        create = page.get_by_role("button", name="New schedule", exact=True)
        create.scroll_into_view_if_needed(timeout=30000)
        shot(page, f"schedules-empty-{kind}.png")

        # Something to write every weekday.
        create.click()
        submit = form.get_by_role("button", name="Create", exact=True)
        submit.click()
        expect(form.get_by_role("alert")).to_contain_text("Fill in every field")
        assert gate["posts"] == []
        form.get_by_label("Name", exact=True).fill("Weekly plan")
        choose("Room", f"#{room_name}")
        form.get_by_label("What the agent should do", exact=True).fill(
            "Write a short checklist for the start of the week.")
        for day in ("Tuesday", "Wednesday", "Thursday", "Friday"):
            form.get_by_role("button", name=day, exact=True).click()
        expect(form.get_by_role("button", name="Monday", exact=True)).to_have_attribute(
            "aria-pressed", "true")
        form.get_by_label("Hour", exact=True).select_option("8")
        form.get_by_label("Minutes", exact=True).select_option("30")
        if phone:
            assert_touch_target(page, form.get_by_role("button", name="Monday", exact=True))
            form.get_by_role("button", name=re.compile("^Time zone")).click()
            zones = page.get_by_role("dialog", name="Time zone")
            zones.get_by_role("searchbox").fill("são paulo")
            expect(zones.get_by_role("radio")).to_have_count(1)
            wait_settled(zones)
            shot(page, "schedules-zone-phone.png")
            zones.get_by_role("radio", name=re.compile("^Sao Paulo")).click()
            expect(zones).to_have_count(0)
        else:
            form.get_by_label("Time zone", exact=True).select_option("America/Sao_Paulo")
        wait_settled(form)
        shots_light_and_dark(page, f"schedules-form-{kind}")
        # What the Gateway refuses is said in words, and nothing typed is lost.
        submit.click()
        expect(form.get_by_role("alert")).to_contain_text("The agent isn’t in the room")
        submit.click()
        expect(form).to_have_count(0)
        plan = {"name": "Weekly plan", "room_id": room_id, "agent_id": "scribe", "does": "run",
                "days": ["mon"], "time": "08:30", "time_zone": "America/Sao_Paulo",
                "language": "en",
                "instructions": "Write a short checklist for the start of the week.",
                "question": "", "people": [], "answer_minutes": 60}
        assert gate["posts"][1] == plan, gate["posts"][1]

        # A standup, from chosen people: never the agent itself.
        create.click()
        choose("What it does", "Collects a standup")
        form.get_by_label("Name", exact=True).fill("Standup")
        choose("Room", f"#{room_name}")
        form.get_by_label("Question", exact=True).fill(question)
        if phone:
            form.get_by_role("button", name=re.compile("^Who answers")).click()
        people = page.get_by_role("dialog", name="Who answers") if phone else form
        person = people.get_by_role("checkbox", name=re.compile("Clara Nunes"))
        expect(person).to_be_visible(timeout=30000)
        expect(people.get_by_role("checkbox")).to_have_count(2)
        person.click()
        expect(person).to_have_attribute("aria-checked", "true")
        expect(people.get_by_role("checkbox", name="Everyone in the room")).to_have_attribute(
            "aria-checked", "false")
        wait_settled(people)
        shots_light_and_dark(page, f"schedules-people-{kind}")
        if phone:
            people.get_by_role("button", name="Done", exact=True).click()
            expect(people).to_have_count(0)
        choose("Time to answer", "2 hours")
        wait_settled(form)
        shots_light_and_dark(page, f"schedules-standup-{kind}")
        submit.click()
        expect(form).to_have_count(0)
        standup = gate["posts"][2]
        assert (standup["does"], standup["question"], standup["people"],
                standup["answer_minutes"], standup["days"]) == (
            "standup", question, [alice["user_id"]], 120,
            ["mon", "tue", "wed", "thu", "fri"]), standup

        # What keeps failing is paused: the list and the sheet say so, and it can go on.
        schedules[0].update(problem="provider_unavailable", failures=3,
                            last_run_at="2026-12-22T11:30:00Z",
                            paused_at="2026-12-22T11:30:20Z")
        open_agent()
        row = page.get_by_role("button", name=re.compile("^Weekly plan"))
        row.scroll_into_view_if_needed(timeout=30000)
        expect(page.get_by_text("Paused after failing several times")).to_be_visible()
        shots_light_and_dark(page, f"schedules-list-{kind}")
        row.click()
        details = page.get_by_role("dialog", name="Weekly plan")
        expect(details).to_contain_text("Paused after failing several times")
        expect(details.get_by_text("Next run")).to_have_count(0)
        wait_settled(details)
        shots_light_and_dark(page, f"schedules-paused-{kind}")
        resume = details.get_by_role("button", name="Resume", exact=True)
        if phone:
            assert_touch_target(page, resume)
        resume.click()
        expect(details.get_by_role("alert")).to_be_visible()
        resume.click()
        expect(resume).to_have_count(0)
        expect(details).to_contain_text("Next run")
        expect(details.get_by_role("alert")).to_have_count(0)

        details.get_by_role("button", name="Delete", exact=True).click()
        ask = page.get_by_role("dialog", name="Delete Weekly plan?")
        wait_settled(ask)
        shot(page, f"schedules-delete-{kind}.png")
        assert len(schedules) == 2
        ask.get_by_role("button", name="Delete", exact=True).click()
        expect(ask).to_have_count(0)
        expect(row).to_have_count(0)
        assert [each["name"] for each in schedules] == ["Standup"]
        page.get_by_role("button", name=re.compile("^Standup")).click()
        details = page.get_by_role("dialog", name="Standup")
        for text in (question, "Clara Nunes", "2 hours"):
            expect(details).to_contain_text(text)
        wait_settled(details)
        shots_light_and_dark(page, f"schedules-details-{kind}")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.context.close()

    for each in rooms.values():
        for who in (bob, alice):
            leave_and_forget(who, each)
    print("PASS: schedules are created, resumed after a pause and deleted, a standup asks chosen "
          "people, and refusals are said in words; phone and desktop.")


def agent_files(browser):
    """Asking an agent about a spreadsheet: a reply to the file that mentions the agent.

    Bob plays the agent. Alice replies to a CSV file, is offered the agent, reads what goes to
    the provider in the composer, and sends. A reply that mentions no agent stays a plain reply.
    """
    (user, password), (other, other_password) = users
    alice = api_login(user, password)
    bob = api_login(other, other_password)
    token, bot = alice["access_token"], bob["access_token"]
    room_id = api("/createRoom", token, {
        "name": f"sales-{stamp}", "preset": "private_chat", "invite": [bob["user_id"]],
        "power_level_content_override": {"users": {bob["user_id"]: 50}},
    })["room_id"]
    room = quote(room_id, safe="")
    api(f"/join/{room}", bot, {})
    api(f"/rooms/{room}/state/com.rimpo.agent/{quote(bob['user_id'], safe='')}", bot, {
        "version": 1, "name": "Notes", "e2ee": True, "provider": "openrouter", "files": True,
    }, method="PUT")
    data = "Data;Cidade;Valor\n03/12/2026;Recife;1.234,56\n04/12/2026;Olinda;99,90\n".encode()
    upload = urllib.request.Request(f"{hs}/_matrix/media/v3/upload", data=data, headers={
        "Authorization": f"Bearer {token}", "Content-Type": "text/csv"})
    with urllib.request.urlopen(upload) as response:
        uri = json.load(response)["content_uri"]
    name = "vendas-dezembro.csv"
    file_id = api(f"/rooms/{room}/send/m.room.message/{stamp}-file", token, {
        "msgtype": "m.file", "body": name, "filename": name, "url": uri,
        "info": {"mimetype": "text/csv", "size": len(data)},
    }, method="PUT")["event_id"]

    def last_text():
        events = api(f"/rooms/{room}/messages?dir=b&limit=10", bot)["chunk"]
        return next((e["content"] for e in events
                     if e["content"].get("msgtype") == "m.text"), {})

    def wait_text(words):
        for _ in range(60):
            if words in last_text().get("body", ""):
                return last_text()
            time.sleep(0.5)
        raise AssertionError(f"{words!r} never arrived: {last_text()}")

    page = new_page(browser, PHONE, touch=True)
    login(page, user, password)
    page.goto(f"{web}/home/{room}/")
    message = page.locator(f'[data-message-id="{file_id}"]')
    expect(message).to_be_visible(timeout=60000)
    composer = page.locator("[data-editable-name=RoomInput]")

    def reply():
        long_press(page, message)
        page.get_by_role("button", name="Reply", exact=True).click()

    ask = page.get_by_role("button", name="Ask Notes", exact=True)
    shares = page.locator("[data-file-question]")

    # Not asking anything of an agent: the reply says nothing about the file to anyone.
    reply()
    expect(ask).to_be_visible(timeout=20000)
    expect(shares).to_have_count(0)
    shot(page, "agent-files-offer.png")
    composer.click()
    page.keyboard.type("thanks for this")
    page.get_by_role("button", name="Send", exact=True).click()
    plain = wait_text("thanks for this")
    assert "com.rimpo.agent.file" not in plain and not plain["body"].startswith("--"), plain

    reply()
    ask.click()
    expect(ask).to_have_count(0)
    expect(shares).to_contain_text("OpenRouter")
    expect(shares).to_contain_text(name)
    page.keyboard.type("what is the total by city?")
    shot(page, "agent-files-ask.png")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button", name="Send", exact=True).click()
    asked = wait_text("what is the total by city?")
    assert asked["body"] == f"--openrouter {bob['user_id']} what is the total by city?", asked
    assert asked["com.rimpo.agent.file"] == {
        "version": 1, "event_id": file_id, "language": "en"}, asked
    assert asked["m.mentions"]["user_ids"] == [bob["user_id"]], asked
    assert asked["m.relates_to"] == {"m.in_reply_to": {"event_id": file_id}}, asked
    expect(shares).to_have_count(0)
    # The confirmation is for the agent; people read the question.
    expect(page.get_by_text("what is the total by city?").first).to_be_visible()
    expect(page.get_by_text("--openrouter")).to_have_count(0)
    page.context.close()
    print("Agent files: a reply to a CSV offers the agent, says what goes to the provider, and "
          "sends the request; a plain reply stays plain.", flush=True)


def catch_up(browser):
    """What someone missed, and the tasks of a transcript, read by an agent for them alone.

    The Gateway is simulated: gateway/tests/test_reading.py covers its rules. Bob is the account
    of the agent and wrote what Alice missed. Nothing is sent before Alice confirms, nothing is
    posted for the summary, and only the tasks she keeps are created.
    """
    (user, password), (other, other_password) = users
    alice, bob = api_login(user, password), api_login(other, other_password)
    said = ["The Aurora launch moves to Thursday, the 14th.", "Finance signed the hosting budget.",
            "Can you check the pricing page before then?", "Clara is preparing the press note.",
            "We still have to pick who presents the demo.", "I’ll share the final deck tonight."]
    transcript = ("WEBVTT\n\n00:00:01.000 --> 00:00:05.000\n<v Marina>I’ll send the deck to "
                  "Clara by Friday.\n\n00:00:06.000 --> 00:00:09.000\n<v Jonas>Someone has to "
                  "book the room.\n\n00:00:10.000 --> 00:00:14.000\n<v Marina>And the pricing "
                  "page needs one more review.\n")

    def make_room(viewport_name):
        room_id = api("/createRoom", alice["access_token"], {
            "name": f"Aurora launch {viewport_name} {stamp}", "preset": "private_chat",
            "invite": [bob["user_id"]]})["room_id"]
        room = quote(room_id, safe="")
        api(f"/join/{room}", bob["access_token"], {})
        api(f"/rooms/{room}/state/m.room.member/{quote(bob['user_id'], safe='')}",
            bob["access_token"], {"membership": "join", "displayname": "Marina"}, method="PUT")

        def send(who, key, content):
            return api(f"/rooms/{room}/send/m.room.message/{stamp}-{viewport_name}-{key}",
                       who["access_token"], content, method="PUT")["event_id"]
        return room_id, room, send

    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    for viewport in (PHONE, DESKTOP):
        phone = viewport is PHONE
        kind = "phone" if phone else "desktop"
        room_id, room, send = make_room(kind)
        upload = urllib.request.Request(
            f"{hs}/_matrix/media/v3/upload", data=transcript.encode(),
            headers={"Authorization": f"Bearer {alice['access_token']}",
                     "Content-Type": "text/vtt"})
        with urllib.request.urlopen(upload) as response:
            uri = json.load(response)["content_uri"]
        file_id = send(alice, "file", {
            "msgtype": "m.file", "body": "launch-meeting.vtt", "url": uri,
            "info": {"mimetype": "text/vtt", "size": len(transcript.encode())}})
        since = send(alice, "last", {"msgtype": "m.text", "body": "Back tomorrow."})
        api(f"/rooms/{room}/receipt/m.read/{quote(since, safe='')}", alice["access_token"], {},
            method="POST")
        ids = [send(bob, index, {"msgtype": "m.text", "body": words})
               for index, words in enumerate(said)]
        now = int(time.time() * 1000)
        gate = {"reads": False, "previews": [], "sends": [], "fail": True}
        confirmation = "ab" * 16

        def gateway(route):
            request = route.request
            path = unquote(request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0])
            if path.endswith(f"/rooms/{room_id}/agents"):
                route.fulfill(json=[{"name": "Notes", "matrixUserId": bob["user_id"],
                                     "provider": "openrouter",
                                     **({"reads": True} if gate["reads"] else {})}])
            elif path.endswith("/reading/missed"):
                gate["previews"].append(request.post_data_json)
                route.fulfill(json={
                    "version": 1, "id": confirmation, "provider": "openrouter", "messages": 6,
                    "first_ts": now - 5_400_000, "last_ts": now, "limited": True, "left_out": 0,
                    "cut": 0})
            elif path.endswith("/reading/transcript"):
                gate["previews"].append(request.post_data_json)
                route.fulfill(json={"version": 1, "id": confirmation, "provider": "openrouter",
                                    "lines": 3, "characters": 120})
            elif path.endswith(f"/reading/{confirmation}/send"):
                body = request.post_data_json
                gate["sends"].append(body)
                if gate["fail"]:
                    gate["fail"] = False
                    route.fulfill(status=502, json={"detail": "provider_unavailable"})
                    return
                made = {"version": 1, "provider": "openrouter", "model": "test/model"}
                if "text" in body:
                    route.fulfill(json={**made, "unsourced": 0, "tasks": [
                        {"title": "Send the deck to Clara", "owner": bob["user_id"],
                         "owner_said": None, "due": "2030-01-04", "passages": [
                             {"line": 1, "text": "Marina: I’ll send the deck to Clara by Friday."}]},
                        {"title": "Book the room", "owner": None, "owner_said": "Jonas",
                         "due": None, "passages": [
                             {"line": 2, "text": "Jonas: Someone has to book the room."}]},
                        {"title": "<b>Review</b> the pricing page", "owner": bob["user_id"],
                         "owner_said": None, "due": None, "passages": [
                             {"line": 3, "text": "Marina: And the pricing page needs one more "
                                                 "review."}]}]})
                    return

                def source(index):
                    return {"event_id": ids[index], "sender": bob["user_id"], "ts": now}
                route.fulfill(json={**made, "unsourced": 1, "messages": 6, "points": [
                    {"text": "The Aurora launch moves to Thursday, the 14th.",
                     "sources": [source(0)]},
                    {"text": "Marina asks you to check the pricing page before the launch.",
                     "sources": [source(2)]},
                    {"text": "Nobody has been picked to present the demo. <img src=x>",
                     "sources": [source(4), source(5)]}]})
            elif path in ("/directory/agents", "/approvals") or path.endswith("/executions"):
                route.fulfill(json=[])
            else:
                route.fulfill(status=404, body="")

        page = new_page(browser, viewport, client_config=config, touch=phone)
        page.context.route("**/rimpo-gateway/**", gateway)
        login(page, user, password)
        offer = page.get_by_role("button", name="Summarize what I missed", exact=True)

        def open_room(position):
            page.goto(web + "/home/")
            page.wait_for_timeout(500)
            api(f"/rooms/{room}/receipt/m.read/{quote(position, safe='')}",
                alice["access_token"], {}, method="POST")
            page.goto(f"{web}/home/{room}/")
            expect(page.get_by_text(said[-1])).to_be_visible(timeout=60000)

        # An agent that doesn't read for people changes nothing in the room.
        open_room(since)
        expect(page.get_by_text("New messages", exact=True)).to_be_visible()
        page.wait_for_timeout(1000)
        expect(offer).to_have_count(0)

        # A receipt never goes back, so what is new now is what Bob writes next.
        gate["reads"] = True
        since = ids[-1]
        page.goto(web + "/home/")
        page.wait_for_timeout(1000)
        api(f"/rooms/{room}/receipt/m.read/{quote(since, safe='')}", alice["access_token"], {},
            method="POST")
        ids = [send(bob, f"new-{index}", {"msgtype": "m.text", "body": words})
               for index, words in enumerate(said)]
        # Opened from the list, without a reload: what the browser stored is older than this.
        page.wait_for_timeout(1500)
        name = f"Aurora launch {kind} {stamp}"
        if phone and page.get_by_text(name, exact=True).count() == 0:
            # An account with spaces starts in one of them.
            find_room_row(page, name).click()
        else:
            row = page.get_by_text(name, exact=True).first
            page.mouse.move(150, 500)
            for _ in range(60):
                # The list only draws what is near, and this account can have many rooms.
                if row.count():
                    break
                page.mouse.wheel(0, 300)
                page.wait_for_timeout(150)
            row.click()
        expect(offer).to_be_visible(timeout=60000)
        wait_settled(offer)  # the room may still be sliding in
        if phone:
            assert_touch_target(page, offer)
        shot(page, f"catch-up-offer-{kind}.png")
        posted = len(api(f"/rooms/{room}/messages?dir=b&limit=100", bob["access_token"])["chunk"])
        offer.click()

        sheet = page.get_by_role("dialog", name="What you missed", exact=True)
        for words in ("6 messages", "Notes", "OpenRouter and the model’s provider",
                      "only the newest part is included"):
            expect(sheet).to_contain_text(words)
        wait_settled(sheet)
        shots_light_and_dark(page, f"catch-up-confirm-{kind}")
        assert gate["previews"] == [{"agent": bob["user_id"], "since": since}], gate["previews"]
        assert gate["sends"] == []

        # A failure says so and asks again, with a new count.
        ask = sheet.get_by_role("button", name="Send to OpenRouter", exact=True)
        ask.click()
        expect(sheet.get_by_role("alert")).to_have_text("That didn’t work. Try again.")
        expect(ask).to_be_enabled()
        assert len(gate["previews"]) == 2
        ask.click()
        points = sheet.locator("[data-reading-summary] > li")
        expect(points).to_have_count(3)
        assert gate["sends"] == [{"language": "en"}] * 2, gate["sends"]
        # What a model writes is only text.
        expect(points.nth(2)).to_contain_text("<img src=x>")
        assert sheet.locator("img[src=x]").count() == 0
        expect(sheet).to_contain_text("1 point was left out")
        expect(sheet).to_contain_text("Only you see this.")
        wait_settled(sheet)
        if phone:
            assert_touch_target(page, sheet.get_by_role("button", name=re.compile(
                "^Go to the message from Marina")).first)
        shots_light_and_dark(page, f"catch-up-summary-{kind}")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

        # A source opens its message, and the summary is still there afterwards.
        points.nth(1).get_by_role("button").click()
        expect(sheet).to_have_count(0)
        page.wait_for_url(lambda url: ids[2] in unquote(url), timeout=15000)
        expect(page.locator(f'[data-message-id="{ids[2]}"]')).to_be_visible()
        after = len(api(f"/rooms/{room}/messages?dir=b&limit=100", bob["access_token"])["chunk"])
        assert after == posted, "the summary posted something in the room"

        page.goto(f"{web}/home/{room}/{quote(file_id, safe='')}/")
        message = page.locator(f'[data-message-id="{file_id}"]')
        expect(message).to_be_visible(timeout=60000)

        # The transcript's own menu, for the tasks in it.
        ask_agent = page.get_by_role("button", name="Ask an agent", exact=True)
        expect(ask_agent).to_be_visible(timeout=30000)
        if phone:
            long_press(page, message)
            menu = page.get_by_role("dialog").last
            find = menu.get_by_role("button", name="Find tasks", exact=True)
            find.scroll_into_view_if_needed()
            wait_settled(menu)
            shot(page, f"catch-up-menu-{kind}.png")
            find.click()
        else:
            message.hover()
            page.get_by_role("button", name="More actions", exact=True).click()
            shot(page, f"catch-up-menu-{kind}.png")
            page.get_by_text("Find tasks", exact=True).click()
        sheet = page.get_by_role("dialog", name="Find tasks in a transcript", exact=True)
        for words in ("launch-meeting.vtt", "3 lines", "Day of the meeting"):
            expect(sheet).to_contain_text(words)
        assert gate["previews"][-1]["text"] == transcript, gate["previews"][-1]
        sent = len(gate["sends"])
        wait_settled(sheet)
        shots_light_and_dark(page, f"transcript-confirm-{kind}")
        assert len(gate["sends"]) == sent
        sheet.get_by_role("button", name="Send to OpenRouter", exact=True).click()

        sheet = page.get_by_role("dialog", name="Proposed tasks", exact=True)
        proposals = sheet.get_by_role("checkbox")
        expect(proposals).to_have_count(3)
        assert gate["sends"][-1] == {"language": "en", "text": transcript}
        expect(proposals.nth(0)).to_be_checked()
        expect(proposals.nth(0)).to_contain_text("I’ll send the deck to Clara by Friday.")
        expect(proposals.nth(1)).not_to_be_checked()
        expect(proposals.nth(2)).to_contain_text("<b>Review</b> the pricing page")
        wait_settled(sheet)
        shots_light_and_dark(page, f"transcript-tasks-{kind}")

        # A task without an owner needs one before it can be chosen.
        proposals.nth(1).click()
        edit = page.get_by_role("dialog", name="Change task", exact=True)
        save = edit.get_by_role("button", name="Save", exact=True)
        expect(save).to_be_disabled()
        shot(page, f"transcript-edit-{kind}.png")
        edit.get_by_role("button", name=re.compile("^Owner")).click()
        page.get_by_role("dialog", name="Owner", exact=True).get_by_role(
            "radio", name=re.compile("You")).click()
        title = edit.get_by_role("textbox", name="What needs to be done", exact=True)
        title.fill("Book the big room")
        save.click()
        expect(proposals.nth(1)).to_be_checked()
        expect(proposals.nth(1)).to_contain_text("Book the big room")
        proposals.nth(2).click()
        expect(proposals.nth(2)).not_to_be_checked()

        def created():
            events = api(f"/rooms/{room}/messages?dir=b&limit=50", bob["access_token"])["chunk"]
            return [event for event in reversed(events) if "com.rimpo.task" in event["content"]]
        assert created() == []
        sheet.get_by_role("button", name="Create 2 tasks", exact=True).click()
        expect(sheet).to_have_count(0)
        tasks_made = created()
        found = [(event["sender"], event["content"]["com.rimpo.task"]) for event in tasks_made]
        assert [task["title"] for _, task in found] == [
            "Send the deck to Clara", "Book the big room"], found
        assert [task["owner"] for _, task in found] == [bob["user_id"], alice["user_id"]], found
        assert all(sender == alice["user_id"] for sender, _ in found), found
        assert all(task["source"] == file_id for _, task in found), found
        assert found[0][1]["due"] == "2030-01-04" and "due" not in found[1][1], found

        # A transcript can also be picked where an agent is asked, for a file that isn't in the room.
        ask_agent.click()
        asking = page.get_by_role("dialog", name="Ask an agent", exact=True)
        choice = asking.get_by_role("button", name="Find tasks in a transcript", exact=True)
        wait_settled(asking)
        shot(page, f"catch-up-ask-{kind}.png")
        with page.expect_file_chooser() as chooser:
            choice.click()
        chooser.value.set_files({"name": "long.txt", "mimeType": "text/plain",
                                 "buffer": b"a" * 200_001})
        sheet = page.get_by_role("dialog", name="Find tasks in a transcript", exact=True)
        previews = len(gate["previews"])
        expect(sheet.get_by_role("alert")).to_contain_text("This is too long.")
        # Trying again wouldn't help, and there is nothing to send.
        ask = sheet.get_by_role("button", name=re.compile("^(Send to|Try again)"))
        expect(ask).to_have_count(0)
        assert len(gate["previews"]) == previews
        wait_settled(sheet)
        shot(page, f"transcript-too-long-{kind}.png")
        page.context.close()
        for person in (alice, bob):
            leave_and_forget(person, room_id)


def issue_approval(browser):
    """An agent's request to create an issue, in the room: the administrator reads all of it at
    full length before the buttons, and the link comes back once it exists. Bob plays the agent;
    the Gateway is simulated."""
    (user, password), (other, other_password) = users
    alice, bob = api_login(user, password), api_login(other, other_password)
    token, bot = alice["access_token"], bob["access_token"]
    room_id = api("/createRoom", token, {
        "name": f"product-{stamp}", "preset": "private_chat", "invite": [bob["user_id"]],
        "power_level_content_override": {"users": {bob["user_id"]: 50}},
    })["room_id"]
    room = quote(room_id, safe="")
    api(f"/join/{room}", bot, {})
    api(f"/rooms/{room}/state/com.rimpo.agent/{quote(bob['user_id'], safe='')}", bot, {
        "version": 1, "name": "Triage", "e2ee": False, "provider": "openrouter",
    }, method="PUT")
    server = alice["user_id"].split(":", 1)[1]
    erin = f"@erin:{server}"
    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    later = datetime.fromtimestamp(time.time() + 600, timezone.utc).isoformat()
    body = f"Asked for by erin:{server}, through an agent in rimpo.\n\n" + "\n\n".join((
        "Since version 4.2, people on Android can't sign in when the password has an accent. "
        "The screen stays on the last step and says nothing.",
        "**Steps**\n1. Install 4.2 on Android 14\n2. Sign in with a password such as `maçã`\n"
        "3. Tap **Sign in**",
        "**What happens**\nThe button spins for ten seconds, then the form is empty again.",
        "**What should happen**\nThe person is signed in, or reads what went wrong.",
        "**Who it affects**\n14 people wrote to support since Monday. On iPhone it works.",
        "Log line: `<b>auth</b> rejected: invalid utf-8 at 0x3` END OF TEXT"))

    def send(key, content):
        return api(f"/rooms/{room}/send/m.room.message/{stamp}-{key}", bot,
                   {"msgtype": "m.notice", "body": "agent", **content}, method="PUT")

    def result(key, **fields):
        send(key, {"com.rimpo.agent.issue": {"version": 1, "repository": "acme/api", **fields}})

    for number, (viewport, scheme) in enumerate(((PHONE, "light"), (DESKTOP, "dark"))):
        identifier = f"{number}d" * 16
        send(f"ask{number}", {"com.rimpo.agent.approval": {
            "version": 1, "id": identifier, "status": "pending", "requester": erin,
            "tool": "Product code: create issue", "expires_at": later, "automatic": True}})
        pending = [{
            "version": 1, "id": identifier, "status": "pending", "agent_id": "triage",
            "room_id": room_id, "requester": erin, "tool_id": "connection:product",
            "tool_version": 3, "tool_name": "Product code: create issue", "risk": "high",
            "permissions": ["https://api.github.com"], "automatic": True,
            "parameters": {"connection": "product", "operation": "create_issue",
                           "repository": "acme/api", "body": body, "labels": ["bug", "android"],
                           "title": "Sign-in fails on Android when the password has an accent"},
            "created_at": later, "expires_at": later}]
        decided = []

        def gateway(route):
            path = route.request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0]
            if path == f"/approvals/{identifier}/decision":
                decided.append(route.request.post_data_json)
                pending.clear()
                route.fulfill(json={})
            elif path == "/approvals":
                route.fulfill(json=pending)
            else:
                route.fulfill(json=[])

        page = new_page(browser, viewport, client_config=config, color_scheme=scheme)
        page.context.route("**/rimpo-gateway/**", gateway)
        login(page, user, password)
        page.goto(f"{web}/home/{room}/")
        card = page.locator(f"[data-approval='{identifier}']")
        expect(card).to_be_visible(timeout=60000)
        for text in ("wants to create an issue in acme/api", "Sends this text to api.github.com",
                     "Asked for by erin", "<b>auth</b>", "END OF TEXT", "android"):
            expect(card).to_contain_text(text)
        # All of it is on the page: nothing scrolls inside the card or is cut.
        cut = card.evaluate("""card => [...card.querySelectorAll('*')].filter(item =>
            item.scrollHeight > item.clientHeight + 1 && item.clientHeight > 0 &&
            getComputedStyle(item).overflowY !== 'visible').length""")
        assert cut == 0, "part of the issue is hidden"
        create = card.get_by_role("button", name="Create issue", exact=True)
        assert create.bounding_box()["y"] > card.get_by_text("END OF TEXT").bounding_box()["y"]
        shot(page, f"issue-approval-{scheme}.png")
        card.evaluate("card => card.scrollIntoView({block: 'start'})")
        shot(page, f"issue-approval-top-{scheme}.png")
        create.click()
        expect(card).to_have_count(0)
        assert decided == [{"decision": "approve"}], decided
        result(f"failed{number}", status="failed", reason="GitHub did not take the issue (status 422)")
        result(f"unknown{number}", status="unknown")
        result(f"created{number}", status="created", number=41 + number)
        link = page.get_by_role("link", name=f"acme/api#{41 + number}")
        expect(link).to_have_attribute("href", f"https://github.com/acme/api/issues/{41 + number}")
        expect(page.locator("[data-issue-result='unknown']").last).to_contain_text(
            "may or may not exist")
        shot(page, f"issue-results-{scheme}.png")
        page.context.close()
    print("Agents: an issue approved word for word and its link verified.", flush=True)


def server_tool_approval(browser):
    """A call of an outside server's tool, on the Agents screen: every argument at full length and
    where it goes, before the buttons, also in long languages. The Gateway is simulated."""
    user, password = users[0]
    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    later = datetime.fromtimestamp(time.time() + 600, timezone.utc).isoformat()
    token = api_login(user, password)["access_token"]
    room_id = api("/createRoom", token, {"name": f"tracker-{stamp}"})["room_id"]
    description = ("Since version 4.2 the form is empty after ten seconds.\n\n" * 12) + "END OF TEXT"
    base = {"version": 1, "status": "pending", "agent_id": "triage", "room_id": room_id,
            "requester": f"@erin:{user.split(':', 1)[1] if ':' in user else 'example.org'}",
            "risk": "high", "automatic": False, "created_at": later, "expires_at": later}
    pending = [
        {**base, "id": "e" * 32, "tool_id": "connection:tracker", "tool_version": 2,
         "tool_name": "Tracker: create_issue", "permissions": ["https://mcp.tracker.example"],
         "parameters": {"connection": "tracker", "server": "tracker", "tool": "create_issue",
                        "arguments": {"title": "Sign-in fails on Android", "team": "ENG",
                                      "priority": 2, "estimate": "2",
                                      "labels": ["bug", "android"],
                                      "description": description}}},
        {**base, "id": "f" * 32, "tool_id": "connection:product", "tool_version": 3,
         "tool_name": "Product code: create issue", "permissions": ["https://api.github.com"],
         "parameters": {"connection": "product", "operation": "create_issue",
                        "repository": "acme/api", "labels": ["bug"], "title": "Sign-in fails",
                        "body": "Asked for by erin:example.org, through an agent in rimpo."}},
    ]

    def gateway(route):
        path = route.request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0]
        route.fulfill(json=pending if path == "/approvals" else [])

    for viewport, scheme, locale in ((PHONE, "dark", "de"), (DESKTOP, "light", "pt-BR"),
                                     (PHONE, "light", "pt-BR"), (DESKTOP, "dark", "de")):
        page = new_page(browser, viewport, client_config=config, color_scheme=scheme)
        page.context.route("**/rimpo-gateway/**", gateway)
        login(page, user, password)
        page.evaluate("language => localStorage.setItem('rimpo.language', language)", locale)
        page.goto(f"{web}/agents/")
        card = page.locator(f"[data-approval='{'e' * 32}']")
        expect(card).to_be_visible(timeout=60000)
        expect(card).to_contain_text({"de": "Sendet dies an", "pt-BR": "Envia isto para"}[locale])
        for text in ("Tracker: create_issue", "mcp.tracker.example", "END OF TEXT", '"2"', "ENG"):
            expect(card).to_contain_text(text)
        assert card.evaluate("card => card.scrollWidth <= card.clientWidth"), "a line is cut"
        buttons = card.get_by_role("button")
        expect(buttons).to_have_count(2)
        assert buttons.first.bounding_box()["y"] > (
            card.get_by_text("END OF TEXT").bounding_box()["y"])
        card.evaluate("card => card.scrollIntoView({block: 'start'})")
        shot(page, f"server-tool-{locale}-{viewport['width']}.png")
        page.locator(f"[data-approval='{'f' * 32}']").evaluate(
            "card => card.scrollIntoView({block: 'end'})")
        shot(page, f"server-tool-issue-{locale}-{viewport['width']}.png")
        page.context.close()
    print("Agents: a call to an outside server shown in full.", flush=True)


def forget_notes(user):
    """Starts over: leaves the person's notes rooms and clears which one the account names."""
    token, user_id = user["access_token"], user["user_id"]
    for room_id in api("/joined_rooms", token)["joined_rooms"]:
        if any(event["type"] == "com.rimpo.notes"
               for event in api(f"/rooms/{quote(room_id)}/state", token)):
            leave_and_forget(user, room_id)
    api(f"/user/{quote(user_id)}/account_data/com.rimpo.notes_room", token, {}, "PUT")


def notes_rooms(user):
    """The rooms marked as notes the person is in, and the one their account names."""
    token = user["access_token"]
    marked = [room_id for room_id in api("/joined_rooms", token)["joined_rooms"]
              if any(event["type"] == "com.rimpo.notes"
                     for event in api(f"/rooms/{quote(room_id)}/state", token))]
    named = api(f"/user/{quote(user['user_id'])}/account_data/com.rimpo.notes_room", token)
    return marked, named.get("room_id")


def personal_notes(browser):
    """Messages to myself, first in Direct: started on a phone and a desktop at once, written on
    one and read on the other, forwarded to, and an ordinary room once someone else is in."""
    alice, bob = (api_login(*user) for user in users[:2])
    forget_notes(alice)
    phone = new_page(browser, PHONE, touch=True)
    desktop = new_page(browser, DESKTOP)
    login(phone, *users[0])
    login(desktop, *users[0])
    # Never made by signing in.
    assert notes_rooms(alice) == ([], None), notes_rooms(alice)

    def composer(page):
        return page.locator("[contenteditable=true]").filter(has_text="Write to yourself")

    def write(page, text):
        composer(page).click()
        page.keyboard.type(text)
        if page is phone:
            page.get_by_role("button", name="Send", exact=True).click()
        else:
            page.keyboard.press("Enter")

    # Both devices create it at the same moment: neither request goes on before the other is made.
    held = []

    def hold(route):
        held.append(route)
        if len(held) == 2:
            for waiting in held:
                waiting.continue_()

    for page in (phone, desktop):
        page.route("**/_matrix/client/v3/createRoom", hold)
        page.goto(web + "/direct/")
    row = phone.get_by_role("button", name=re.compile("^Messages to myself"))
    nav = desktop.get_by_role("button", name=re.compile("^Messages to myself"))
    expect(row).to_be_visible(timeout=30000)
    expect(nav).to_be_visible(timeout=30000)
    shot(phone, "notes-phone-list-new.png")
    shot(desktop, "notes-desktop-list-new.png")
    row.click()
    nav.click()
    expect(composer(phone)).to_be_visible(timeout=30000)
    expect(composer(desktop)).to_be_visible(timeout=30000)
    assert len(held) == 2, held
    for page in (phone, desktop):
        page.unroute("**/_matrix/client/v3/createRoom")
    poll_api(lambda: len(notes_rooms(alice)[0]) == 1, "the spare notes room is left")
    marked, room_id = notes_rooms(alice)
    assert marked == [room_id], (marked, room_id)
    for page in (phone, desktop):
        page.wait_for_url(re.compile("/direct/" + re.escape(quote(room_id, safe="!:")) + "|"
                                     + re.escape(quote(room_id, safe=""))), timeout=30000)
        expect(page.get_by_text("Keep ideas, links, photos and files here")).to_be_visible()

    state = {event["type"]: event["content"]
             for event in api(f"/rooms/{quote(room_id)}/state", alice["access_token"])}
    assert state["m.room.encryption"]["algorithm"] == "m.megolm.v1.aes-sha2"
    assert state["m.room.join_rules"]["join_rule"] == "invite"
    assert state["m.room.history_visibility"]["history_visibility"] == "joined"

    # This account has no key backup: said here once, on each device.
    for page in (phone, desktop):
        notice = page.get_by_role("region",
                                  name="What you keep here may not open on another device")
        expect(notice).to_be_visible(timeout=30000)
        shot(page, f"notes-{'phone' if page is phone else 'desktop'}-empty.png")
        notice.get_by_role("button", name="Got it").click()
        expect(notice).to_have_count(0)
    phone.reload()
    expect(composer(phone)).to_be_visible(timeout=30000)
    phone.wait_for_timeout(1500)
    expect(phone.get_by_role("region", name="What you keep here may not open")).to_have_count(0)

    # Nothing meant for company.
    for page in (phone, desktop):
        for label in ("Call", "Video call", "Voice call", "Start call", "Invite", "People"):
            expect(page.get_by_role("button", name=label, exact=True)).to_have_count(0)

    # Written on one device, read on the other, both ways.
    write(phone, f"Buy coffee {stamp}")
    expect(desktop.get_by_text(f"Buy coffee {stamp}").last).to_be_visible(timeout=30000)
    write(desktop, f"Call the plumber {stamp}")
    expect(phone.get_by_text(f"Call the plumber {stamp}").last).to_be_visible(timeout=30000)
    sent = api(f"/rooms/{quote(room_id)}/messages?dir=b&limit=20", alice["access_token"])["chunk"]
    assert not [event for event in sent if event["type"] == "m.room.message"], sent
    assert stamp not in json.dumps(sent), "a note reached the server unencrypted"

    # First in Direct, with its last message.
    phone.goto(web + "/direct/")
    row = phone.get_by_role("button", name=re.compile("^Messages to myself"))
    expect(row).to_contain_text(f"Call the plumber {stamp}", timeout=30000)
    expect(row).not_to_contain_text("You:")
    expect(row).to_have_count(1)
    shot(phone, "notes-phone-direct.png")

    # A message forwarded there: that conversation comes first in the list.
    source = shared_room(alice, bob, f"notes-source-{stamp}", f"Trip {stamp}")
    api(f"/rooms/{quote(source)}/send/m.room.message/{uuid.uuid4().hex}", bob["access_token"],
        {"msgtype": "m.text", "body": f"Train at nine {stamp}"}, "PUT")
    desktop.goto(web + "/home/" + quote(source))
    message = desktop.get_by_text(f"Train at nine {stamp}").last
    message.hover(timeout=30000)
    message.click(button="right")
    desktop.get_by_role("menuitem", name="Forward").or_(
        desktop.get_by_role("button", name="Forward", exact=True)).first.click()
    dialog = desktop.get_by_role("dialog", name="Forward message")
    first = dialog.get_by_role("radio").first
    expect(first).to_contain_text("Messages to myself")
    expect(dialog.get_by_role("radio", name=re.compile("^Messages to myself"))).to_have_count(1)
    first.click()
    shot(desktop, "notes-desktop-forward.png")
    dialog.get_by_role("button", name="Forward", exact=True).click()
    expect(dialog).to_have_count(0)
    desktop.goto(web + "/direct/")
    desktop.get_by_role("link", name="Messages to myself", exact=True).click()
    expect(desktop.get_by_text(f"Train at nine {stamp}").last).to_be_visible(timeout=30000)
    shot(desktop, "notes-desktop.png")
    row.click()
    expect(phone.get_by_text(f"Train at nine {stamp}").last).to_be_visible(timeout=30000)
    shot(phone, "notes-phone.png")

    # Someone else in it, by another app: no longer notes on either device, and nothing is lost.
    api(f"/rooms/{quote(room_id)}/invite", alice["access_token"], {"user_id": bob["user_id"]})
    api(f"/rooms/{quote(room_id)}/join", bob["access_token"], {})
    for page in (phone, desktop):
        page.wait_for_url(re.compile("/home/"), timeout=30000)
        expect(composer(page)).to_have_count(0)
        expect(page.get_by_text(f"Buy coffee {stamp}").last).to_be_visible(timeout=30000)
    desktop.goto(web + "/direct/")
    nav.click()  # opening it starts new notes
    expect(composer(desktop)).to_be_visible(timeout=30000)
    # Commands that would bring someone in, or lose the notes, are not offered.
    composer(desktop).click()
    desktop.keyboard.type("/")
    expect(desktop.get_by_text("/me", exact=True)).to_be_visible()
    for command in ("/invite", "/leave"):
        expect(desktop.get_by_text(command, exact=True)).to_have_count(0)
    marked, named = notes_rooms(alice)
    assert named != room_id and set(marked) == {named, room_id}, (marked, named)
    for user in (bob, alice):
        leave_and_forget(user, room_id)
        leave_and_forget(user, source)
    forget_notes(alice)
    phone.context.close()
    desktop.context.close()

    # With a key backup there is nothing to warn about. Bob's account, as in verify_prompt: Alice's
    # stays without one, since the tests that run after this sign in to it on a phone.
    forget_notes(bob)
    backed_up = new_page(browser, DESKTOP)
    login(backed_up, *users[1])
    set_up_secure_messaging(backed_up, users[1][1])
    backed_up.goto(web + "/direct/")
    backed_up.get_by_role("button", name=re.compile("^Messages to myself")).click()
    expect(composer(backed_up)).to_be_visible(timeout=30000)
    backed_up.wait_for_timeout(5000)
    expect(backed_up.get_by_role("region", name="What you keep here may not open")
           ).to_have_count(0)
    backed_up.context.close()
    forget_notes(bob)


# Records what the page asks the system to show, with the permission given.
FAKE_NOTIFICATIONS = """
window.__notifications = [];
window.Notification = class {
  static permission = 'granted';
  static requestPermission = async () => 'granted';
  constructor(title, options) {
    window.__notifications.push({ title, body: options?.body });
    window.__lastNotification = this;
  }
  close() {}
};
"""


def display_name(user, username):
    """The name others see. An earlier scenario may have changed it."""
    profile = api(f"/profile/{quote(user['user_id'], safe='')}/displayname", user["access_token"])
    return profile.get("displayname") or username


def clear_activity(user):
    """Reads every message and declines every invite that earlier scenarios left this person."""
    token = user["access_token"]
    rooms = api("/sync?timeout=0", token)["rooms"]
    for room_id in rooms.get("invite", {}):
        api(f"/rooms/{quote(room_id, safe='')}/leave", token, {}, method="POST")
    for room_id, data in rooms.get("join", {}).items():
        counts = [data.get("unread_notifications", {}),
                  *data.get("unread_thread_notifications", {}).values()]
        if any(count.get("notification_count") for count in counts):
            last = data["timeline"]["events"][-1]["event_id"]
            api(f"/rooms/{quote(room_id, safe='')}/receipt/m.read/{quote(last, safe='')}",
                token, {}, method="POST")


def reminders(browser):
    """A reminder set on the phone is found in Activity on the desktop, falls due on both, is
    postponed on one and done on the other. Account data holds IDs and times, never text."""
    alice, bob = (api_login(*user) for user in users[:2])
    token = alice["access_token"]
    room_id = shared_room(alice, bob, f"reminders-{stamp}", "Purchasing")
    room = quote(room_id, safe="")
    path = f"/user/{quote(alice['user_id'], safe='')}/account_data/com.rimpo.reminders"

    def stored():
        return api(path, token)["items"]

    def store(*items):
        api(path, token, {"version": 1, "items": [
            {"room_id": room_id, "event_id": event_id, "due_ts": due, "created_ts": 1}
            for event_id, due in items]}, "PUT")

    def now():
        return int(time.time() * 1000)

    def send(text):
        return api(f"/rooms/{room}/send/m.room.message/{uuid.uuid4().hex}", bob["access_token"],
                   {"msgtype": "m.text", "body": text}, "PUT")["event_id"]

    store()
    mark_all_read(token)
    reject_invites(token)
    text = f"Can you look over the supplier contract before we sign? {stamp}"
    event_id = send(text)
    phone = new_page(browser, PHONE, touch=True)
    desktop = new_page(browser, DESKTOP)
    for page in (phone, desktop):
        page.add_init_script(FAKE_NOTIFICATIONS)
        login(page, *users[0])

    # Set from the message's actions, with one tap on a time.
    phone.goto(web + "/home/" + room)
    message = phone.get_by_text(text).last
    expect(message).to_be_visible(timeout=60000)
    phone.wait_for_timeout(1000)
    long_press(phone, message)
    phone.get_by_role("button", name="Remind me", exact=True).click()
    sheet = phone.get_by_role("dialog", name="Remind me")
    expect(sheet.get_by_text("Rimpo notifies you only while it’s open.")).to_be_visible()
    wait_settled(sheet)
    for row in sheet.get_by_role("button").all():
        assert row.bounding_box()["height"] >= 48, row.inner_text()
    shots_light_and_dark(phone, "reminders-phone-sheet")
    sheet.get_by_role("button", name="Tomorrow morning").click()
    expect(sheet).to_have_count(0)
    expect(phone.locator("[data-message-reminder]")).to_contain_text("tomorrow", timeout=30000)
    shot(phone, "reminders-phone-message.png")
    [item] = stored()
    assert set(item) == {"room_id", "event_id", "due_ts", "created_ts"}, item
    assert (item["room_id"], item["event_id"]) == (room_id, event_id), item

    # The other device has it: on its day in the agenda, and in the message's menu.
    desktop.goto(web + "/day/agenda/")
    upcoming = desktop.locator("[data-agenda-event=reminder]")
    expect(upcoming).to_contain_text(text, timeout=60000)
    shot(desktop, "reminders-desktop-upcoming.png")
    upcoming.click()
    desktop.get_by_role("dialog").get_by_role("button", name="Open conversation").click()
    message = desktop.locator("[data-message-id]").get_by_text(text)
    message.click(button="right", timeout=30000)
    desktop.get_by_role("button", name="Change reminder", exact=True).last.click()
    dialog = desktop.get_by_role("dialog", name="Change reminder")
    expect(dialog).to_contain_text("Set for tomorrow")
    shot(desktop, "reminders-desktop-dialog.png")

    # A date and time of one's own: the calendar offers no day that is over.
    dialog.get_by_role("button", name="Pick a date and time").click()
    expect(dialog.get_by_role("button", name="Previous month")).to_be_disabled()
    dialog.get_by_role("button", name="Next month").click()
    dialog.get_by_role("button", name="Next month").click()
    far = (datetime.now().replace(day=1) + timedelta(days=31)).replace(day=1)
    far = (far + timedelta(days=31)).replace(day=20)
    dialog.get_by_role("button", name=re.compile(f"{far.strftime('%B')} 20, {far.year}$")).click()
    dialog.get_by_label("Hour", exact=True).select_option("16")
    dialog.get_by_label("Minutes", exact=True).select_option("30")
    shot(desktop, "reminders-desktop-custom.png")
    dialog.get_by_role("button", name=re.compile("^Save")).click()
    expect(dialog).to_have_count(0)
    # The page's own time zone decides what 16:30 is.
    due = desktop.evaluate("(day) => new Date(day + 'T16:30').getTime()", far.strftime("%Y-%m-%d"))
    assert [item["due_ts"] for item in stored()] == [due], stored()

    # It falls due while both are open: in Activity, counted, and notified once on each.
    clear_activity(alice)
    dot = phone.get_by_role("navigation", name="Primary").locator("[data-activity-dot]")
    phone.goto(web + "/home/")
    desktop.goto(web + "/home/")
    expect(desktop.get_by_role("button", name=re.compile("^Activity"))).to_be_visible(
        timeout=60000)
    expect(phone.get_by_role("navigation", name="Primary")).to_be_visible(timeout=60000)
    expect(dot).to_have_count(0)
    store((event_id, now() + 5000))
    expect(dot).to_be_visible(timeout=30000)
    bob_name = display_name(bob, users[1][0])
    for page in (phone, desktop):
        page.wait_for_function("window.__notifications.length > 0", timeout=30000)
        assert page.evaluate("window.__notifications") == [
            {"title": "Reminder in Purchasing", "body": f"Message from {bob_name}"}]
    desktop.goto(web + "/inbox/notifications/")
    panel = desktop.get_by_role("region", name="Activity", exact=True)
    due_row = "[data-reminder=due]"
    expect(panel.locator(due_row)).to_contain_text(text, timeout=60000)
    expect(panel.get_by_role("heading", name="Needs you", exact=True)).to_be_visible()
    desktop.wait_for_timeout(1500)
    assert desktop.evaluate("window.__notifications") == [], "notified again after a reload"
    shot(desktop, "reminders-desktop-due.png")

    # Opened in place from the phone's Activity, then postponed there: gone from both lists.
    phone.get_by_role("link", name=re.compile("^Activity")).click()
    row = phone.locator(due_row)
    expect(row).to_contain_text(text, timeout=30000)
    shots_light_and_dark(phone, "reminders-phone-due")
    row.locator("[data-activity-row]").click()
    phone.wait_for_url(re.compile("/" + re.escape(quote(event_id, safe="")) + "/?$"))
    expect(phone.get_by_text(text).last).to_be_visible(timeout=30000)
    phone.go_back()
    row.get_by_role("button", name="Postpone", exact=True).click()
    sheet = phone.get_by_role("dialog", name="Postpone reminder")
    wait_settled(sheet)
    shot(phone, "reminders-phone-postpone.png")
    sheet.get_by_role("button", name="In 1 hour").click()
    expect(row).to_have_count(0, timeout=30000)
    expect(panel.locator(due_row)).to_have_count(0, timeout=30000)
    expect(dot).to_have_count(0)
    [item] = stored()
    assert abs(item["due_ts"] - now() - 3600_000) < 60_000, item

    # A click on a message's notification opens the room at that message, not the list of them.
    other = quote(shared_room(alice, bob, f"notified-{stamp}", "Suppliers"), safe="")
    desktop.evaluate("document.hasFocus = () => false")
    note_id = api(f"/rooms/{other}/send/m.room.message/{uuid.uuid4().hex}", bob["access_token"],
                  {"msgtype": "m.text", "body": "The new prices are in"}, "PUT")["event_id"]
    desktop.wait_for_function("window.__notifications.length > 0", timeout=30000)
    assert desktop.evaluate("window.__notifications[0].title") == "Suppliers"
    desktop.evaluate("window.__lastNotification.onclick()")
    desktop.wait_for_url(re.compile("/" + re.escape(quote(note_id, safe="")) + "/?$"))
    expect(desktop.get_by_text("The new prices are in").last).to_be_visible(timeout=30000)
    desktop.evaluate("delete document.hasFocus")
    desktop.goto(web + "/inbox/notifications/")
    expect(panel).to_be_visible(timeout=60000)

    # Done on the desktop clears the phone. A deleted message says so, and can be cleared too.
    gone_id = send(f"Old draft {stamp}")
    store((event_id, now() - 1000), (gone_id, now() - 2000))
    expect(row).to_have_count(2, timeout=30000)
    api(f"/rooms/{room}/redact/{quote(gone_id, safe='')}/{uuid.uuid4().hex}", bob["access_token"],
        {}, "PUT")
    gone = phone.locator(due_row).filter(has_text="Message unavailable")
    expect(gone).to_have_count(1, timeout=30000)
    expect(gone.get_by_role("button")).to_have_count(1)
    shot(phone, "reminders-phone-gone.png")
    gone.get_by_role("button", name="Done", exact=True).click()
    expect(row).to_have_count(1, timeout=30000)
    panel.locator(due_row).get_by_role("button", name="Done", exact=True).click()
    expect(row).to_have_count(0, timeout=30000)
    expect(dot).to_have_count(0)
    assert stored() == [], stored()

    phone.context.close()
    desktop.context.close()
    for user in (bob, alice):
        leave_and_forget(user, room_id)
    print("Reminders: set, found and changed on another device, due and notified once on each, "
          "postponed, done, and a deleted message.", flush=True)


POLL_START = "org.matrix.msc3381.poll.start"
POLL_RESPONSE = "org.matrix.msc3381.poll.response"
POLL_END = "org.matrix.msc3381.poll.end"
POLL_TEXT = "org.matrix.msc1767.text"


def element_poll(question, options, limit=1, kind="disclosed", **change):
    """A start event shaped as Element sends it; options get the IDs "0", "1"..."""
    listed = "\n".join(f"{n}. {text}" for n, text in enumerate(options, 1))
    return {
        POLL_TEXT: f"{question}\n{listed}",
        POLL_START: {
            "kind": f"org.matrix.msc3381.poll.{kind}", "max_selections": limit,
            "question": {POLL_TEXT: question, "body": question, "msgtype": "m.text"},
            "answers": [{"id": str(n), POLL_TEXT: text} for n, text in enumerate(options)],
            **change,
        },
    }


def poll_reference(poll_id, **content):
    return {"m.relates_to": {"rel_type": "m.reference", "event_id": poll_id}, **content}


def polls_in(browser, alice, bob, encrypted):
    """One room: rimpo's own polls between two clients, then events another client would send."""
    kind = "encrypted" if encrypted else "plain"
    initial = [{"type": "m.room.encryption", "state_key": "",
                "content": {"algorithm": "m.megolm.v1.aes-sha2"}}] if encrypted else []
    name = f"Trip {kind} {stamp}"
    room_id = room_by_alias(alice, f"polls-{kind}-{stamp}", {
        "name": name, "preset": "private_chat", "invite": [bob["user_id"]],
        "initial_state": initial})
    room = quote(room_id, safe="")
    api("/join/" + room, bob["access_token"], {})

    def raw(user, event_type, content):
        return api(f"/rooms/{room}/send/{event_type}/{uuid.uuid4().hex}", user["access_token"],
                   content, method="PUT")["event_id"]

    def sent(event_type):
        found = api(f"/rooms/{room}/messages?dir=b&limit=60", bob["access_token"])["chunk"]
        return [event for event in found if event["type"] == event_type]

    phone = new_page(browser, PHONE, touch=True)
    desktop = new_page(browser, DESKTOP)
    login(phone, *users[0])
    login(desktop, *users[1])
    for page in (phone, desktop):
        page.goto(f"{web}/home/{room}/")
        expect(page.locator("[contenteditable=true]").first).to_be_visible(timeout=30000)
        page.wait_for_timeout(1500)

    def card(page, question):
        return page.locator("[data-poll]").filter(has_text=question)

    def option(page, question, text):
        return card(page, question).locator("[data-poll-option]").filter(has_text=text)

    # Alice writes one on the phone. What is missing is said at its field.
    question = f"Where do we eat {stamp}?"
    phone.locator("[data-phone-composer]").get_by_role("button", name="Attach", exact=True).click()
    sheet = phone.get_by_role("dialog", name="Attach")
    wait_settled(sheet)
    shot(phone, f"polls-{kind}-attach.png")
    sheet.get_by_role("button", name="Poll", exact=True).click()
    form = phone.get_by_role("dialog", name="New poll")
    expect(form).to_be_visible()
    wait_settled(form)
    expect(form.get_by_label("Question")).to_be_focused()
    send = form.get_by_role("button", name="Send", exact=True)
    assert_touch_target(phone, send)
    send.click()
    expect(form.get_by_text("Write a question.")).to_be_visible()
    expect(form.get_by_text("Write at least two options.")).to_be_visible()
    shot(phone, f"polls-{kind}-errors.png")
    form.get_by_label("Question").fill(question)
    form.get_by_label("Option 1").fill("Pizza by the river")
    form.get_by_label("Option 1").press("Enter")
    expect(form.get_by_label("Option 2")).to_be_focused()
    expect(form.get_by_label("Option 3")).to_have_count(0)
    phone.keyboard.type("Pizza by the river")
    expect(form.get_by_text("This option is already in the list.")).to_be_visible()
    form.get_by_label("Option 2").fill("Sushi")
    expect(form.get_by_text("This option is already in the list.")).to_have_count(0)
    form.get_by_label("Option 3").fill("Whatever is still open when we get there")
    # Closed by accident: nothing is lost.
    phone.keyboard.press("Escape")
    expect(form).to_have_count(0)
    phone.locator("[data-phone-composer]").get_by_role("button", name="Attach", exact=True).click()
    phone.get_by_role("dialog", name="Attach").get_by_role("button", name="Poll").click()
    expect(form.get_by_label("Option 3")).to_have_value("Whatever is still open when we get there")
    wait_settled(form)
    shot(phone, f"polls-{kind}-form.png")
    send.click()
    expect(form).to_have_count(0)
    expect(card(phone, question)).to_be_visible()
    expect(card(phone, question)).to_contain_text("No votes yet", timeout=30000)
    if encrypted:
        poll_api(lambda: len(sent("m.room.encrypted")) == 1, "the poll was not sent")
        poll_id = sent("m.room.encrypted")[0]["event_id"]
    else:
        poll_api(lambda: len(sent(POLL_START)) == 1, "the poll was not sent")
        start = sent(POLL_START)[0]
        poll_id = start["event_id"]
        body = start["content"][POLL_START]
        assert body["question"][POLL_TEXT] == question, start
        assert body["kind"] == "org.matrix.msc3381.poll.disclosed" and body["max_selections"] == 1
        assert [answer[POLL_TEXT] for answer in body["answers"]] == [
            "Pizza by the river", "Sushi", "Whatever is still open when we get there"], start
        assert len({answer["id"] for answer in body["answers"]}) == 3, start
        assert start["content"][POLL_TEXT].startswith(question), start

    # Bob answers on the desktop, Alice sees it, votes and changes the vote with one tap each.
    sushi, pizza = option(desktop, question, "Sushi"), option(desktop, question, "Pizza")
    expect(sushi.get_by_role("button")).to_be_visible(timeout=30000)
    sushi.get_by_role("button").click()
    expect(sushi.get_by_role("button")).to_have_attribute("aria-pressed", "true")
    mine = option(phone, question, "Pizza").get_by_role("button")
    theirs = option(phone, question, "Sushi").get_by_role("button")
    expect(theirs).to_have_accessible_name(re.compile("Sushi.*1 vote, 100%"), timeout=30000)
    assert_touch_target(phone, mine)
    assert mine.bounding_box()["height"] >= 48, mine.bounding_box()
    mine.tap()
    expect(mine).to_have_attribute("aria-pressed", "true")
    expect(option(desktop, question, "Pizza")).to_contain_text("1 · 50%", timeout=30000)
    expect(card(phone, question)).to_contain_text("2 people voted")
    shots_light_and_dark(phone, f"polls-{kind}-phone-open")
    shots_light_and_dark(desktop, f"polls-{kind}-desktop-open")
    theirs.tap()
    expect(mine).to_have_attribute("aria-pressed", "false")
    expect(option(desktop, question, "Sushi")).to_contain_text("2 · 100%", timeout=30000)
    if encrypted:
        # Votes say which poll they are for, as other clients need, and nothing else.
        votes = [event for event in sent("m.room.encrypted")
                 if event["content"].get("m.relates_to", {}).get("event_id") == poll_id]
        assert len(votes) == 3, votes
        assert not sent(POLL_START) and not sent(POLL_RESPONSE), "a poll went in the clear"
    else:
        votes = sent(POLL_RESPONSE)
        assert len(votes) == 3, votes
        assert all(event["content"]["m.relates_to"] ==
                   {"rel_type": "m.reference", "event_id": poll_id} for event in votes), votes
        assert votes[0]["content"][POLL_RESPONSE]["answers"] == [start["content"][POLL_START][
            "answers"][1]["id"]], votes[0]

    # Who voted.
    card(phone, question).get_by_role("button", name="2 people voted").tap()
    voters = phone.get_by_role("dialog", name="Who voted")
    wait_settled(voters)
    expect(voters.get_by_role("listitem")).to_have_count(2)
    shot(phone, f"polls-{kind}-voters.png")
    phone.keyboard.press("Escape")
    expect(voters).to_have_count(0)
    card(desktop, question).get_by_role("button", name="2 people voted").click()
    expect(desktop.get_by_role("dialog", name="Who voted")).to_be_visible()
    shot(desktop, f"polls-{kind}-voters-desktop.png")
    desktop.keyboard.press("Escape")

    # Bob may not end Alice's poll: he has no button, and his end event does nothing.
    expect(card(desktop, question).get_by_role("button", name="End poll")).to_have_count(0)
    raw(bob, POLL_END, poll_reference(poll_id, **{POLL_END: {}, POLL_TEXT: "Forged end"}))
    # An unencrypted vote as Element shapes it, for an option that does not exist: Bob has none.
    raw(bob, POLL_RESPONSE, poll_reference(poll_id, **{POLL_RESPONSE: {"answers": ["nope"]}}))
    expect(card(phone, question)).to_contain_text("1 person voted", timeout=30000)
    expect(card(phone, question)).to_have_attribute("data-poll", "open")
    expect(phone.get_by_text("Forged end")).to_have_count(0)
    expect(phone.get_by_text(re.compile("ended the poll"))).to_have_count(0)
    pizza.get_by_role("button").click()
    expect(option(phone, question, "Pizza")).to_contain_text("1 · 50%", timeout=30000)
    sushi.get_by_role("button").click()
    expect(option(phone, question, "Sushi")).to_contain_text("2 · 100%", timeout=30000)

    # A device that starts cold counts the same votes.
    desktop.reload()
    expect(option(desktop, question, "Sushi")).to_contain_text("2 · 100%", timeout=60000)

    # Alice ends it: a question first, then the winner everywhere, and no more votes.
    card(phone, question).get_by_role("button", name="End poll").tap()
    confirm = phone.get_by_role("dialog", name="End this poll?")
    wait_settled(confirm)
    shot(phone, f"polls-{kind}-end.png")
    confirm.get_by_role("button", name="Cancel").click()
    expect(confirm).to_have_count(0)
    card(phone, question).get_by_role("button", name="End poll").tap()
    wait_settled(confirm)
    confirm.get_by_role("button", name="End poll").click()
    expect(confirm).to_have_count(0, timeout=30000)
    for page in (phone, desktop):
        expect(card(page, question)).to_have_attribute("data-poll", "ended", timeout=30000)
        expect(option(page, question, "Sushi")).to_contain_text("Most votes")
        expect(card(page, question).get_by_role("button", name=re.compile("Sushi|End"))
               ).to_have_count(0)
        expect(page.get_by_role("button", name=f"ended the poll “{question}”")).to_be_visible()
    shots_light_and_dark(phone, f"polls-{kind}-phone-ended")
    shots_light_and_dark(desktop, f"polls-{kind}-desktop-ended")
    if not encrypted:
        end = [event for event in sent(POLL_END) if event["sender"] == alice["user_id"]]
        assert len(end) == 1 and end[0]["content"][POLL_TEXT] == (
            "The poll has ended. Top answer: Sushi"), end
        assert end[0]["content"]["m.relates_to"]["event_id"] == poll_id, end
    raw(bob, POLL_RESPONSE, poll_reference(poll_id, **{POLL_RESPONSE: {"answers": []}}))
    phone.wait_for_timeout(1500)
    expect(option(phone, question, "Sushi")).to_contain_text("2 · 100%")

    # Results kept for the end, several answers, as Element sends them: no number until then, on
    # screen or in a name.
    hidden = f"Which days {stamp}?"
    hidden_id = raw(bob, POLL_START, element_poll(hidden, ["Friday", "Saturday", "Sunday"], 2,
                                                  "undisclosed"))
    friday = option(phone, hidden, "Friday").get_by_role("button")
    raw(bob, POLL_RESPONSE, poll_reference(hidden_id, **{POLL_RESPONSE: {"answers": ["0", "1"]}}))
    expect(friday).to_be_enabled(timeout=30000)
    friday.tap()
    option(phone, hidden, "Saturday").get_by_role("button").tap()
    expect(option(phone, hidden, "Saturday").get_by_role("button")
           ).to_have_attribute("aria-pressed", "true")
    phone.wait_for_timeout(1500)
    expect(friday).to_have_accessible_name("Friday")
    expect(friday).to_have_attribute("aria-pressed", "true")
    expect(card(phone, hidden)).to_contain_text("Results show when the poll ends")
    assert not re.search(r"\d+ ?(·|%|vote|people|person)", card(phone, hidden).inner_text())
    shots_light_and_dark(phone, f"polls-{kind}-hidden")
    raw(bob, POLL_END, poll_reference(hidden_id, **{POLL_END: {}, POLL_TEXT: "Ended"}))
    expect(option(phone, hidden, "Friday")).to_contain_text("Tied", timeout=30000)
    expect(option(phone, hidden, "Friday")).to_contain_text("2 · 100%")
    shot(phone, f"polls-{kind}-tie.png")

    if not encrypted:
        poll_other_forms(phone, desktop, alice, bob, raw, sent, card, option, name)
    phone.context.close()
    desktop.context.close()
    for user in (bob, alice):
        leave_and_forget(user, room_id)
    print(f"Polls ({kind}): created, answered, changed, listed voters, ended, hidden results "
          "and a tie.", flush=True)


def poll_other_forms(phone, desktop, alice, bob, raw, sent, card, option, name):
    """The merged form, broken polls, and where a poll is named: lists, replies, threads."""
    # The form merged into the specification is read, and answered in the same form.
    question = f"Bus or train {stamp}?"
    stable_id = raw(bob, "m.poll.start", {
        "m.text": [{"body": f"{question} 1. Bus 2. Train"}],
        "m.poll": {"kind": "m.disclosed", "max_selections": 1,
                   "question": {"m.text": [{"body": question}]},
                   "answers": [{"m.id": "bus", "m.text": [{"body": "Bus"}]},
                               {"m.id": "train", "m.text": [{"body": "Train"}]}]},
    })
    option(phone, question, "Train").get_by_role("button").tap(timeout=30000)
    poll_api(lambda: sent("m.poll.response"), "no vote in the merged form")
    vote = sent("m.poll.response")[0]["content"]
    assert vote == poll_reference(stable_id, **{"m.selections": ["train"]}), vote

    # Broken ones show their text and offer nothing to vote on.
    for number, change in enumerate((
            {"answers": [{"id": str(n), POLL_TEXT: str(n)} for n in range(21)]},
            {"answers": [{"id": "0", POLL_TEXT: "x"}, {"id": "0", POLL_TEXT: "y"}]},
            {"answers": "none"}, {"max_selections": "2"})):
        text = f"Broken {number} {stamp} <b>bold</b>"
        raw(bob, POLL_START, element_poll(text, ["Yes", "No"], **change))
        broken = phone.locator('[data-poll="text"]').filter(has_text=text)
        expect(broken).to_contain_text("1. Yes", timeout=30000)
        expect(broken.get_by_role("button")).to_have_count(0)

    # A deleted poll is a deleted message.
    gone = f"Never mind {stamp}?"
    gone_id = raw(bob, POLL_START, element_poll(gone, ["Yes", "No"]))
    expect(card(phone, gone)).to_be_visible(timeout=30000)
    api(f"/rooms/{quote(room_on_screen(phone), safe='')}/redact/{quote(gone_id, safe='')}/"
        f"{uuid.uuid4().hex}", bob["access_token"], {}, method="PUT")
    expect(card(phone, gone)).to_have_count(0, timeout=30000)

    # Its actions: copied and answered as text, never forwarded away from its votes.
    last = f"Who drives {stamp}?"
    last_id = raw(bob, POLL_START, element_poll(last, ["Alice", "Bob"]))
    expect(card(phone, last)).to_be_visible(timeout=30000)
    phone.wait_for_timeout(500)
    long_press(phone, card(phone, last).get_by_text(last))
    actions = phone.get_by_role("dialog", name="Message actions")
    wait_settled(actions)
    expect(actions.get_by_role("button", name="Copy text", exact=True)).to_be_visible()
    expect(actions.get_by_role("button", name="Forward", exact=True)).to_have_count(0)
    shot(phone, "polls-actions.png")
    actions.get_by_role("button", name="Reply", exact=True).click()
    expect(phone.locator("[data-phone-composer]")).to_contain_text(f"Poll: {last}")
    phone.keyboard.type("Not me")
    phone.get_by_role("button", name="Send", exact=True).click()
    expect(phone.locator("[data-message-id]").filter(has_text="Not me")
           ).to_contain_text(f"Poll: {last}", timeout=30000)
    shot(phone, "polls-reply.png")

    # A poll inside a thread is sent to the thread, and answered there.
    room_url = phone.url
    phone.goto(room_url.rstrip("/") + "/")
    root = f"Let us plan {stamp}"
    root_id = raw(alice, "m.room.message", {"msgtype": "m.text", "body": root})
    row = phone.locator(f'[data-message-id="{root_id}"]')
    expect(row).to_be_visible(timeout=30000)
    phone.wait_for_timeout(500)
    long_press(phone, row.get_by_text(root))
    wait_settled(actions)
    actions.get_by_role("button", name="Reply in thread", exact=True).click()
    composer = phone.locator("[data-phone-composer]")
    composer.get_by_role("button", name="Attach", exact=True).click(timeout=30000)
    phone.get_by_role("dialog", name="Attach").get_by_role("button", name="Poll").click()
    form = phone.get_by_role("dialog", name="New poll")
    threaded = f"Which car {stamp}?"
    form.get_by_label("Question").fill(threaded)
    form.get_by_label("Option 1").fill("The red one")
    form.get_by_label("Option 2").fill("The van")
    form.get_by_role("button", name="Send", exact=True).click()
    option(phone, threaded, "The van").get_by_role("button").tap(timeout=30000)
    expect(option(phone, threaded, "The van")).to_contain_text("1 · 100%", timeout=30000)
    in_thread = [event for event in sent(POLL_START) if event["sender"] == alice["user_id"]][0]
    relation = in_thread["content"]["m.relates_to"]
    assert relation["rel_type"] == "m.thread" and relation["event_id"] == root_id, in_thread
    shot(phone, "polls-thread.png")

    # The conversation list names the last poll.
    raw(bob, POLL_START, element_poll(f"One more {stamp}?", ["Yes", "No"]))
    phone.goto(web + "/home/")
    expect(find_room_row(phone, name)).to_contain_text(f"Poll: One more {stamp}?", timeout=30000)
    shot(phone, "polls-list.png")

    # Desktop: the attach button offers a file or a poll.
    desktop.get_by_role("button", name="Add", exact=True).click()
    shot(desktop, "polls-desktop-menu.png")
    desktop.get_by_role("button", name="Poll", exact=True).click()
    form = desktop.get_by_role("dialog", name="New poll")
    expect(form.get_by_label("Question")).to_be_focused()
    several = f"What do we bring {stamp}?"
    form.get_by_label("Question").fill(several)
    for number, text in enumerate(("Sunscreen", "Cards", "Speaker"), 1):
        form.get_by_label(f"Option {number}").fill(text)
    form.get_by_role("switch", name="Allow more than one answer").click()
    form.get_by_role("switch", name="Hide results until the poll ends").click()
    shots_light_and_dark(desktop, "polls-desktop-form")
    form.get_by_role("button", name="Send poll").click()
    expect(form).to_have_count(0)
    for text in ("Sunscreen", "Cards"):
        option(desktop, several, text).get_by_role("button").click(timeout=30000)
    poll_api(lambda: any(len(event["content"].get(POLL_RESPONSE, {}).get("answers", [])) == 2
                         for event in sent(POLL_RESPONSE)), "both answers were not sent")
    mine = [event for event in sent(POLL_START) if event["sender"] == bob["user_id"]][0]
    assert mine["content"][POLL_START]["max_selections"] == 3, mine
    assert mine["content"][POLL_START]["kind"] == "org.matrix.msc3381.poll.undisclosed", mine
    # The desktop's confirmation, and Escape.
    card(desktop, several).get_by_role("button", name="End poll").click()
    confirm = desktop.get_by_role("dialog", name="End this poll?")
    shot(desktop, "polls-desktop-end.png")
    desktop.keyboard.press("Escape")
    expect(confirm).to_have_count(0)
    card(desktop, several).get_by_role("button", name="End poll").click()
    confirm.get_by_role("button", name="End poll").click()
    expect(card(desktop, several)).to_have_attribute("data-poll", "ended", timeout=30000)
    expect(option(desktop, several, "Cards")).to_contain_text("Tied")


def room_on_screen(page):
    """The ID of the room on screen."""
    return unquote(page.url.split("/home/", 1)[1].split("/", 1)[0].split("?", 1)[0])


def polls(browser):
    """Polls between a phone and a desktop, in a plain and an encrypted room, and with events
    shaped as Element's and as the merged specification's."""
    alice, bob = (api_login(*user) for user in users[:2])
    for encrypted in (False, True):
        polls_in(browser, alice, bob, encrypted)


def task_message(title, owner, due=None):
    """A task as another client could send it."""
    return {"msgtype": "m.text", "body": f"Task: {title}", "m.mentions": {},
            "com.rimpo.task": {"version": 1, "title": title, "owner": owner,
                               **({"due": due} if due else {})}}


def tasks_in(browser, alice, bob, alice_page, bob_page, encrypted):
    """A task made from a message on a phone, done by its owner on a desktop. Returns the room."""
    kind = "encrypted" if encrypted else "plain"
    name = f"Print shop {kind} {stamp}"
    room_id = api("/createRoom", alice["access_token"], {
        "name": name, "preset": "private_chat", "invite": [bob["user_id"]],
        "initial_state": [{"type": "m.room.encryption", "state_key": "",
                           "content": {"algorithm": "m.megolm.v1.aes-sha2"}}] if encrypted else [],
    })["room_id"]
    room = quote(room_id, safe="")
    api(f"/join/{room}", bob["access_token"], {})

    def sent(user, content):
        return api(f"/rooms/{room}/send/m.room.message/{uuid.uuid4().hex}", user["access_token"],
                   content, "PUT")["event_id"]

    # Bob writes, Alice makes it a task for him: four taps after the long press.
    ask = f"Send the poster to the printer {kind}"
    bob_page.goto(f"{web}/home/{room}/")
    bob_field = bob_page.locator("[contenteditable=true]").last
    expect(bob_field).to_be_visible(timeout=30000)
    alice_page.goto(f"{web}/home/{room}/")
    expect(alice_page.locator("[data-phone-composer] [contenteditable=true]")).to_be_visible(
        timeout=30000)
    bob_field.click()
    bob_page.keyboard.type(ask)
    bob_page.keyboard.press("Enter")
    message = alice_page.get_by_text(ask, exact=True).last
    expect(message).to_be_visible(timeout=30000)
    alice_page.wait_for_timeout(800)
    long_press(alice_page, message)
    alice_page.get_by_role("button", name="Create task", exact=True).click()
    sheet = alice_page.get_by_role("dialog", name="Create task")
    wait_settled(sheet)
    expect(sheet.get_by_role("textbox")).to_have_value(ask)
    shot(alice_page, f"tasks-{kind}-form.png")
    sheet.get_by_role("button", name=re.compile("^Owner")).click()
    owners = alice_page.get_by_role("dialog", name="Owner")
    # The person who wrote the message comes right after oneself.
    expect(owners.get_by_role("radio").nth(1)).to_contain_text(
        display_name(bob, users[1][0]))
    assert_touch_target(alice_page, owners.get_by_role("radio").nth(1))
    shot(alice_page, f"tasks-{kind}-owner.png")
    owners.get_by_role("radio").nth(1).click()
    sheet.get_by_role("button", name=re.compile("^Due date")).click()
    dates = alice_page.get_by_role("dialog", name="Due date")
    expect(dates.get_by_role("radio", name=re.compile("^Tomorrow"))).to_be_visible()
    shot(alice_page, f"tasks-{kind}-due.png")
    # Back leaves the calendar, then the dates, and not the task.
    dates.get_by_role("radio", name=re.compile("^Choose a date")).click()
    expect(dates.get_by_role("radio")).to_have_count(0)
    alice_page.go_back()
    expect(dates.get_by_role("radio")).to_have_count(5)
    alice_page.go_back()
    expect(sheet.get_by_role("textbox")).to_have_value(ask)
    sheet.get_by_role("button", name=re.compile("^Due date")).click()
    dates.get_by_role("radio", name=re.compile("^Tomorrow")).click()
    sheet.get_by_role("button", name="Create task", exact=True).click()
    expect(sheet).to_have_count(0)

    card = alice_page.get_by_role("group", name=f"Task: {ask}")
    expect(card).to_be_visible(timeout=30000)
    expect(card).to_contain_text("Tomorrow")
    check = card.get_by_role("checkbox")
    expect(check).to_be_enabled(timeout=30000)
    alice_page.wait_for_timeout(500)
    assert_touch_target(alice_page, check)
    shot(alice_page, f"tasks-{kind}-card.png")

    events = api(f"/rooms/{room}/messages?dir=b&limit=20", bob["access_token"])["chunk"]
    if encrypted:
        assert not any(e["type"] == "m.room.message" for e in events), "a task left unencrypted"
    else:
        # What other Matrix clients show, and whom they notify.
        content = next(e["content"] for e in events if "com.rimpo.task" in e["content"])
        lines = content["body"].split("\n")
        assert lines[0] == f"Task: {ask}" and lines[1].startswith("Owner: "), content
        assert lines[2].startswith("Due: ") and content["msgtype"] == "m.text", content
        assert content["m.mentions"] == {"user_ids": [bob["user_id"]]}, content
        assert content["com.rimpo.task"]["owner"] == bob["user_id"], content

    # On Bob's list, by date, and done from there; Alice sees it.
    bob_page.goto(web + "/day/tasks/")
    row = bob_page.get_by_role("listitem").filter(has_text=ask)
    expect(row).to_be_visible(timeout=30000)
    expect(row).to_contain_text(f"#{name}")
    expect(bob_page.get_by_role("region", name="Next 7 days")).to_contain_text(ask)
    row.get_by_role("checkbox").click()
    expect(row.get_by_role("checkbox")).to_be_checked()
    expect(card.get_by_role("checkbox")).to_be_checked(timeout=30000)
    # Finished here, it stays under Done today, so that a slip can be undone.
    done = bob_page.get_by_role("region", name="Done today")
    done.get_by_role("listitem").filter(has_text=ask).get_by_role("checkbox").click(timeout=30000)
    expect(card.get_by_role("checkbox")).not_to_be_checked(timeout=30000)
    row.get_by_role("button", name=re.compile(re.escape(ask))).click()
    bob_page.get_by_role("complementary", name="Task", exact=True).get_by_role(
        "button", name=f"Open #{name}").click()
    expect(bob_page.get_by_role("group", name=f"Task: {ask}")).to_be_visible(timeout=30000)

    if not encrypted:
        # Bob may not change what Alice keeps for herself, whatever another client sends.
        late = f"Pay the deposit {stamp}"
        yesterday = datetime.fromtimestamp(time.time() - 2 * 86400).strftime("%Y-%m-%d")
        task_id = sent(alice, task_message(late, alice["user_id"], yesterday))
        sent(bob, {"msgtype": "m.notice", "body": f"Done: {late}",
                   "m.relates_to": {"rel_type": "m.reference", "event_id": task_id},
                   "com.rimpo.task.change": {"version": 1, "done": True}})
        sent(bob, task_message("Broken", "nobody"))
        expect(alice_page.get_by_text("Task: Broken")).to_be_visible(timeout=30000)
        expect(alice_page.get_by_text(f"Done: {late}")).to_be_visible(timeout=30000)
        overdue = alice_page.get_by_role("group", name=f"Task: {late}")
        expect(overdue.get_by_role("checkbox")).not_to_be_checked()
        expect(overdue).to_contain_text("Overdue: ")
        shot(alice_page, "tasks-overdue.png")
        others = bob_page.get_by_role("group", name=f"Task: {late}")
        expect(others).to_be_visible(timeout=30000)
        expect(others.get_by_role("checkbox")).to_have_count(0)
        expect(others.get_by_role("button")).to_have_count(0)

        # Alice hands it to Bob, who may then finish it.
        overdue.get_by_role("button").click()
        change = alice_page.get_by_role("dialog", name="Change task")
        expect(change.get_by_role("button", name="Save")).to_be_disabled()
        change.get_by_role("button", name=re.compile("^Owner")).click()
        alice_page.get_by_role("dialog", name="Owner").get_by_role("radio").nth(1).click()
        shot(alice_page, "tasks-change.png")
        change.get_by_role("button", name="Save").click()
        others.get_by_role("checkbox").click(timeout=30000)
        expect(overdue.get_by_role("checkbox")).to_be_checked(timeout=30000)
    return room_id, ask


def tasks(browser):
    """Tasks: made from a message, changed by those who may, and listed across rooms until
    their room is left. In a plain and in an encrypted room."""
    alice, bob = (api_login(*user) for user in users[:2])
    index = f"/user/{quote(bob['user_id'])}/account_data/com.rimpo.my_tasks"

    def listed():
        try:
            return api(index, bob["access_token"]).get("items", [])
        except urllib.error.HTTPError:
            return []

    for user in (alice, bob):
        api(f"/user/{quote(user['user_id'])}/account_data/com.rimpo.my_tasks",
            user["access_token"], {}, "PUT")
    alice_page, bob_page = new_page(browser, PHONE, touch=True), new_page(browser, DESKTOP)
    login(alice_page, *users[0])
    login(bob_page, *users[1])
    plain, plain_ask = tasks_in(browser, alice, bob, alice_page, bob_page, False)
    secret, secret_ask = tasks_in(browser, alice, bob, alice_page, bob_page, True)

    # Both rooms on one list. The account holds IDs only, as it isn't encrypted.
    bob_page.goto(web + "/day/tasks/")
    for ask in (plain_ask, secret_ask):
        expect(bob_page.get_by_role("listitem").filter(has_text=ask)).to_be_visible(timeout=30000)
    shot(bob_page, "tasks-mine-desktop.png")
    poll_api(lambda: {item["room_id"] for item in listed()} == {plain, secret}, "not on the list")
    assert all(set(item) == {"room_id", "event_id"} for item in listed()), listed()

    # A new device has the same list. The encrypted task waits for its key; it is not left out
    # without a word.
    phone = new_page(browser, PHONE, touch=True)
    login(phone, *users[1])
    phone.goto(web + "/tasks/")  # the address it had before My day
    # Bob may have a key backup by now, and then the app asks to protect a new device first.
    skip = phone.get_by_role("button", name="Skip for now", exact=True)
    rows = phone.get_by_role("listitem").filter(has_text=plain_ask)
    expect(skip.or_(rows)).to_be_visible(timeout=60000)
    if skip.count():
        skip.click()
        phone.get_by_role("dialog", name="Skip verification?").get_by_role(
            "button", name="Skip", exact=True).click()
    expect(phone.get_by_role("listitem").filter(has_text=plain_ask)).to_be_visible(timeout=30000)
    expect(phone.get_by_role("listitem").filter(has_text=secret_ask).or_(
        phone.get_by_text("1 task can’t be read on this device right now."))).to_be_visible(
            timeout=30000)
    wait_settled(phone.get_by_role("checkbox").first)  # the screen may still be sliding in
    expect(skip).to_have_count(0)
    assert_touch_target(phone, phone.get_by_role("checkbox").first)
    shot(phone, "tasks-mine-phone.png")

    # Tasks of a room that was left go away.
    api(f"/rooms/{quote(plain, safe='')}/leave", bob["access_token"], {})
    for page in (bob_page, phone):
        expect(page.get_by_role("listitem").filter(has_text=plain_ask)).to_have_count(
            0, timeout=30000)
    expect(bob_page.get_by_role("listitem").filter(has_text=secret_ask)).to_be_visible()
    for page in (alice_page, bob_page, phone):
        page.context.close()
    for user in (bob, alice):
        leave_and_forget(user, plain)
        leave_and_forget(user, secret)
        api(f"/user/{quote(user['user_id'])}/account_data/com.rimpo.my_tasks",
            user["access_token"], {}, "PUT")
    print("Tasks: made from messages in a plain and an encrypted room, done and reopened, refused "
          "to others, listed across rooms, gone with the room.", flush=True)


DELAYED = "/org.matrix.msc4140/delayed_events"


def waiting_messages(user):
    """What the server holds for this person to send later."""
    while True:
        try:
            return api(DELAYED, user["access_token"], version="unstable")["delayed_events"]
        except urllib.error.HTTPError as error:
            if error.code != 429:  # Synapse allows one a second by default, the app's included
                raise
            time.sleep(1)


def cancel_waiting(user):
    for event in waiting_messages(user):
        api(f"{DELAYED}/{quote(event['delay_id'])}/cancel", user["access_token"], {}, "POST",
            version="unstable")


def room_field(page):
    return page.locator("[data-editable-name=RoomInput]")


def open_plain_room(page, room_id):
    page.goto(f"{web}/home/{quote(room_id, safe='')}/")
    expect(room_field(page)).to_be_visible(timeout=60000)
    page.wait_for_timeout(1000)


def composer_action(page, name):
    """Opens the composer's menu, and in it an entry (which may have a note under its label)."""
    if page.viewport_size["width"] < 700:
        page.get_by_role("button", name="Attach", exact=True).click()
        wait_settled(page.get_by_role("dialog", name="Attach"))
    else:
        page.get_by_role("button", name="Add", exact=True).click()
    page.get_by_role("button", name=re.compile("^" + name)).click()
    dialog = page.get_by_role("dialog", name=name)
    expect(dialog).to_be_visible(timeout=15000)
    wait_settled(dialog)
    return dialog


def scheduled_messages(browser):
    """Messages the server sends later: whether it can, scheduling, changing, deleting, a change
    that fails halfway, and never in an encrypted room."""
    alice, bob = (api_login(*user) for user in users[:2])
    cancel_waiting(alice)
    server = alice["user_id"].split(":", 1)[1]
    rooms = []

    def make_room(name, **extra):
        room_id = api("/createRoom", alice["access_token"], {
            "name": f"{name}-{stamp}", "preset": "private_chat", "invite": [bob["user_id"]],
            **extra})["room_id"]
        api("/join/" + quote(room_id, safe=""), bob["access_token"], {})
        rooms.append(room_id)
        return room_id

    plain = make_room("later")
    secret = make_room("later-secret", initial_state=[{
        "type": "m.room.encryption", "state_key": "",
        "content": {"algorithm": "m.megolm.v1.aes-sha2"}}])

    def events(room_id):
        """What Bob gets from the server, as it is stored there."""
        found = api(f"/rooms/{quote(room_id, safe='')}/messages?dir=b&limit=50",
                    bob["access_token"])["chunk"]
        return [e for e in found if e["type"] in ("m.room.message", "m.room.encrypted")]

    page = new_page(browser, PHONE, touch=True)
    login(page, *users[0])
    open_plain_room(page, plain)
    field = room_field(page)
    puts = []
    page.on("request", lambda request: puts.append(request.url)
            if request.method == "PUT" and "/delayed_event/" in request.url else None)
    versions = "**/_matrix/client/versions"

    def without_support(route):
        original = route.fetch()
        body = original.json()
        body["unstable_features"]["org.matrix.msc4140"] = False
        route.fulfill(response=original, json=body)

    # The server has it off: the entry stays, says so, and what is written stays too. The page
    # already knows that this server can, so it starts again with that answer.
    draft = f"See you at nine {stamp}"
    page.route(versions, without_support)
    page.reload()
    expect(field).to_be_visible(timeout=60000)
    page.wait_for_timeout(1000)
    field.click()
    page.keyboard.type(draft)
    page.get_by_role("button", name="Attach", exact=True).click()
    expect(page.get_by_role("button", name="Schedule message Off on this server")).to_be_visible()
    shot(page, "scheduled_off_menu.png")
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_have_count(0)
    dialog = composer_action(page, "Schedule message")
    expect(dialog).to_contain_text("Scheduling isn’t turned on for this server")
    expect(dialog.get_by_role("button")).to_have_count(0)
    shot(page, "scheduled_off.png")
    page.go_back()
    expect(dialog).to_have_count(0)
    expect(field).to_contain_text(draft)

    # A check that fails is not a "no", and can be tried again there.
    page.unroute(versions)
    page.route(versions, lambda route: route.abort())
    dialog = composer_action(page, "Schedule message")
    expect(dialog).to_contain_text("Couldn’t check")
    expect(dialog).not_to_contain_text("isn’t turned on")
    shot(page, "scheduled_unknown.png")
    # Turned on in the meantime: no need to sign in again.
    page.unroute(versions)
    dialog.get_by_role("button", name="Try again", exact=True).click()
    tomorrow = dialog.get_by_role("button", name=re.compile("^Tomorrow morning"))
    expect(tomorrow).to_be_visible(timeout=15000)
    assert puts == [], puts

    # A refusal keeps the text.
    delayed_put = "**/org.matrix.msc4140/rooms/*/delayed_event/**"

    def refuse(errcode, status):
        return lambda route: route.fulfill(status=status, json={"errcode": errcode, "error": ""})

    page.route(delayed_put, refuse("ORG.MATRIX.MSC4140_DELAY_TOO_LARGE", 400))
    tomorrow.click()
    expect(dialog.get_by_role("alert")).to_contain_text("further ahead than this server allows")
    page.unroute(delayed_put)
    expect(field).to_contain_text(draft)
    tomorrow.click()
    expect(dialog).to_have_count(0, timeout=15000)
    strip = page.get_by_role("button", name=re.compile("^1 scheduled message"))
    expect(strip).to_be_visible(timeout=15000)
    expect(field).not_to_contain_text(draft)
    held = waiting_messages(alice)
    assert [e["content"]["body"] for e in held] == [draft], held
    assert events(plain) == [], "sent instead of scheduled"

    # Another device has the same list, without anything of its own.
    desktop = new_page(browser, DESKTOP)
    login(desktop, *users[0])
    open_plain_room(desktop, plain)
    desktop.get_by_role("button", name=re.compile("^1 scheduled message")).click(timeout=30000)
    panel = desktop.get_by_role("dialog", name="Scheduled messages")
    panel.get_by_role("button", name=re.compile(draft)).click()
    editing = desktop.get_by_role("dialog", name="Edit scheduled message")

    # Changing it: the second step fails, nothing waits any more, and the new text is still there.
    changed = f"See you at ten {stamp}"
    text = editing.locator("[contenteditable=true]")
    text.click()
    desktop.keyboard.press("ControlOrMeta+a")
    desktop.keyboard.type(changed)
    desktop.route(delayed_put, refuse("M_LIMIT_EXCEEDED", 429))
    editing.get_by_role("button", name="Save", exact=True).click()
    expect(editing.get_by_role("alert")).to_contain_text("too many requests")
    assert waiting_messages(alice) == []
    expect(text).to_contain_text(changed)
    desktop.unroute(delayed_put)
    desktop.keyboard.press("Escape")
    expect(editing).to_have_count(0)
    # It survives a reload, and goes back into the message field.
    desktop.reload()
    expect(room_field(desktop)).to_be_visible(timeout=60000)
    stopped = desktop.get_by_role("alert").filter(has_text="no longer scheduled")
    expect(stopped).to_contain_text(changed, timeout=30000)
    shot(desktop, "scheduled_stopped.png")
    stopped.get_by_role("button", name="Put back in the field", exact=True).click()
    expect(stopped).to_have_count(0)
    expect(room_field(desktop)).to_contain_text(changed)

    # Scheduled again with formatting and a mention. The delay is cut short on its way, so the
    # server sends it while this runs.
    desktop.wait_for_timeout(500)  # the field takes focus once the button is gone
    room_field(desktop).click()
    desktop.keyboard.press("ControlOrMeta+a")
    desktop.wait_for_timeout(300)  # the editor follows the selection with a short delay
    desktop.keyboard.press("Backspace")
    expect(room_field(desktop)).not_to_contain_text("See you")
    desktop.keyboard.type("**Ready** @" + users[1][0])
    desktop.get_by_role("button", name=re.compile(re.escape(bob["user_id"]))).first.click()
    desktop.keyboard.type(changed)

    def soon(route):
        body = route.request.post_data_json
        route.continue_(post_data=json.dumps({**body, "delay_ms": 8000}))

    desktop.route(delayed_put, soon)
    dialog = composer_action(desktop, "Schedule message")
    dialog.get_by_role("button", name=re.compile("^In 1 hour")).click()
    expect(dialog).to_have_count(0, timeout=15000)
    desktop.unroute(delayed_put)
    assert events(plain) == [], "sent at once"
    # Closed before its time: it is the server that sends it.
    desktop.context.close()
    poll_api(lambda: events(plain), "the server did not send the scheduled message")
    (sent,) = events(plain)
    assert sent["sender"] == alice["user_id"] and sent["type"] == "m.room.message", sent
    assert re.match("<strong[^>]*>Ready</strong>", sent["content"]["formatted_body"]), sent
    assert sent["content"]["body"].endswith(changed), sent
    assert sent["content"]["m.mentions"] == {"user_ids": [bob["user_id"]]}, sent
    assert waiting_messages(alice) == []

    # Deleting, after a question.
    field.click()
    page.keyboard.type(f"Never {stamp}")
    dialog = composer_action(page, "Schedule message")
    dialog.get_by_role("button", name=re.compile("^Tomorrow morning")).click()
    strip.click()
    dialog = page.get_by_role("dialog", name="Scheduled messages")
    dialog.get_by_role("button", name=re.compile("^Never")).click()
    dialog = page.get_by_role("dialog", name="Edit scheduled message")
    dialog.get_by_role("button", name="Delete", exact=True).click()
    expect(dialog).to_contain_text("Delete this scheduled message?")
    dialog.get_by_role("button", name="Delete", exact=True).click()
    expect(page.get_by_role("dialog")).to_have_count(0, timeout=15000)
    expect(strip).to_have_count(0)
    assert waiting_messages(alice) == []

    # A room that becomes encrypted while a message waits: the server would send it in the clear.
    waiting = f"Before the lock {stamp}"
    field.click()
    page.keyboard.type(waiting)
    dialog = composer_action(page, "Schedule message")
    dialog.get_by_role("button", name=re.compile("^Tomorrow morning")).click()
    expect(strip).to_be_visible(timeout=15000)
    api(f"/rooms/{quote(plain, safe='')}/state/m.room.encryption/", alice["access_token"],
        {"algorithm": "m.megolm.v1.aes-sha2"}, "PUT")
    stopped = page.get_by_role("alert").filter(has_text="now encrypted")
    expect(stopped).to_contain_text(waiting, timeout=30000)
    assert waiting_messages(alice) == []

    # In an encrypted room the entry says why, and nothing leaves the device.
    puts.clear()
    open_plain_room(page, secret)
    private = f"Only for us {stamp}"
    field.click()
    page.keyboard.type(private)
    dialog = composer_action(page, "Schedule message")
    expect(dialog).to_contain_text("can’t be scheduled in encrypted rooms")
    expect(dialog.get_by_role("button")).to_have_count(0)
    shot(page, "scheduled_encrypted.png")
    page.go_back()
    expect(field).to_contain_text(private)
    assert puts == [] and waiting_messages(alice) == [], puts
    page.get_by_role("button", name="Send", exact=True).click()
    poll_api(lambda: events(secret), "the message was not sent")
    (sent,) = events(secret)
    assert sent["type"] == "m.room.encrypted" and private not in json.dumps(sent), sent

    # Settings say the same.
    page.goto(web + "/settings/appearance/")
    row = page.get_by_text("Scheduled messages", exact=True).locator("xpath=../..")
    expect(row.get_by_role("status")).to_have_text("On", timeout=30000)

    page.context.close()
    for room_id in rooms:
        leave_and_forget(alice, room_id)
        leave_and_forget(bob, room_id)
    print("Scheduled messages: off, unknown and on told apart; scheduled, changed, deleted, sent "
          f"by {server} with the app closed; none in encrypted rooms.", flush=True)


def message_templates(browser):
    """Text kept to write again: made on a phone, used on a desktop, and never sent by itself."""
    alice, bob = (api_login(*user) for user in users[:2])
    data = f"/user/{quote(alice['user_id'])}/account_data/com.rimpo.templates"
    api(data, alice["access_token"], {}, "PUT")
    room_id = api("/createRoom", alice["access_token"], {
        "name": f"templates-{stamp}", "preset": "private_chat"})["room_id"]

    def saved():
        return api(data, alice["access_token"]).get("items", [])

    def sent():
        found = api(f"/rooms/{quote(room_id, safe='')}/messages?dir=b&limit=30",
                    alice["access_token"])["chunk"]
        return [e for e in found if e["type"] == "m.room.message"]

    # The empty list leads to the first one, which starts with what is written.
    page = new_page(browser, PHONE, touch=True)
    login(page, *users[0])
    open_plain_room(page, room_id)
    field = room_field(page)
    field.click()
    page.keyboard.type("We got your **order**.")
    dialog = composer_action(page, "Templates")
    expect(dialog).to_contain_text("No templates yet")
    expect(dialog).to_contain_text("Your server can read them too")
    dialog.get_by_role("button", name="New template from your text", exact=True).click()
    form = page.get_by_role("dialog", name="New template")
    expect(form.locator("[contenteditable=true]")).to_contain_text("We got your")
    form.get_by_label("Name (optional)").fill("Order received")
    assert_keyboard_leaves(page, form.get_by_label("Name (optional)"),
                           form.get_by_role("button", name="Save", exact=True),
                           "phone-template-keyboard.png")
    form.get_by_role("button", name="Save", exact=True).click()
    row = page.get_by_role("dialog").get_by_role("button", name=re.compile("^Order received"))
    expect(row).to_be_visible(timeout=15000)
    (item,) = saved()
    assert re.search("<strong[^>]*>order</strong>", item["formatted_body"]), item
    page.go_back()
    expect(page.get_by_role("dialog")).to_have_count(0)

    # On the desktop, by the slash command; between what is already written.
    desktop = new_page(browser, DESKTOP)
    login(desktop, *users[0])
    open_plain_room(desktop, room_id)
    desk_field = room_field(desktop)
    desk_field.click()
    desktop.keyboard.type("/templ")
    expect(desktop.get_by_text("/me", exact=True)).to_have_count(0)
    expect(desktop.get_by_text("/template", exact=True)).to_be_visible()
    desktop.keyboard.press("Tab")
    desktop.keyboard.press("Enter")
    panel = desktop.get_by_role("dialog", name="Templates")
    expect(panel).to_be_visible(timeout=15000)
    desktop.keyboard.press("Escape")
    expect(panel).to_have_count(0)
    desk_field.click()
    desktop.keyboard.type("Hi!  Bye.")
    for _ in range(5):
        desktop.keyboard.press("ArrowLeft")
    panel = composer_action(desktop, "Templates")
    panel.get_by_role("button", name=re.compile("^Order received")).click()
    expect(panel).to_have_count(0)
    expect(desk_field).to_contain_text(re.compile(r"Hi! We got your \W*order\W* Bye\."))
    desktop.wait_for_timeout(1000)
    assert sent() == [], "inserting a template sent it"
    desktop.keyboard.press("Enter")
    poll_api(sent, "the message was not sent")
    (message,) = sent()
    assert re.fullmatch(r"Hi! We got your <strong[^>]*>order</strong>\. Bye\.",
                        message["content"]["formatted_body"]), message

    # Changed on one device while the other adds one: both stay.
    panel = composer_action(desktop, "Templates")
    panel.get_by_role("button", name="Edit template: Order received", exact=True).click()
    form = desktop.get_by_role("dialog", name="Edit template")
    form.get_by_label("Name (optional)").fill("Order confirmed")
    form.get_by_role("button", name="Save", exact=True).click()
    expect(panel.get_by_role("button", name=re.compile("^Order confirmed"))).to_be_visible(
        timeout=15000)
    now = int(time.time() * 1000)
    items = [{**item, "updated_ts": item["updated_ts"]},
             {"id": "other", "body": "From another device", "updated_ts": now}]
    api(data, alice["access_token"], {"version": 1, "items": items}, "PUT")
    poll_api(lambda: {i.get("name", i["body"]) for i in saved()}
             == {"Order confirmed", "From another device"}, f"not settled: {saved()}")

    # Many of them get a search, and one can be deleted after a question.
    items = saved() + [{"id": f"t{i}", "name": f"Reply {i}", "body": f"Text {i}",
                        "updated_ts": now - i - 1} for i in range(8)]
    api(data, alice["access_token"], {"version": 1, "items": items}, "PUT")
    panel.get_by_role("searchbox", name="Search templates").fill("another")
    expect(panel.get_by_role("button", name=re.compile("^Edit template"))).to_have_count(1)
    panel.get_by_role("button", name="Edit template: From another device", exact=True).click()
    form.get_by_role("button", name="Delete", exact=True).click()
    expect(form).to_contain_text("Delete this template?")
    form.get_by_role("button", name="Delete", exact=True).click()
    poll_api(lambda: "other" not in [i["id"] for i in saved()], "not deleted")

    # A list from a newer version is left alone.
    newer = {"version": 2, "items": [{"something": "else"}]}
    api(data, alice["access_token"], newer, "PUT")
    expect(panel).to_contain_text("newer version of rimpo", timeout=15000)
    assert api(data, alice["access_token"]) == newer

    api(data, alice["access_token"], {}, "PUT")
    page.context.close()
    desktop.context.close()
    leave_and_forget(alice, room_id)
    print("Message templates: made, inserted at the cursor without sending, changed on two "
          "devices, searched and deleted.", flush=True)


def photo_png(top, bottom, size=256):
    """A small picture with two flat colors, so a test can tell it from initials."""
    def chunk(kind, data):
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))
    rows = b"".join(b"\0" + bytes(top if y < size * 0.6 else bottom) * size for y in range(size))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))


def room_photos(browser):
    """The photo of a space and of a room: chosen and removed on the phone by who may change it,
    seen by another member as it changes, who is not offered to change it."""
    (user, password), (other, other_password) = users
    alice, bob = api_login(user, password), api_login(other, other_password)
    server = alice["user_id"].split(":", 1)[1]

    def fresh(alias, name, **extra):
        room_id = room_by_alias(alice, alias, {"name": name, "preset": "public_chat", **extra})
        api(f"/join/{quote(room_id, safe='')}", bob["access_token"], {})
        api(f"/rooms/{quote(room_id, safe='')}/state/m.room.avatar/", alice["access_token"], {},
            method="PUT")
        return room_id

    space_id = fresh("phone-smoke-photo-space", "Photo space",
                     creation_content={"type": "m.space"})
    room_id = fresh("phone-smoke-photo-room", "photo-room")
    api(f"/rooms/{quote(space_id, safe='')}/state/m.space.child/{quote(room_id, safe='')}",
        alice["access_token"], {"via": [server]}, method="PUT")

    def saved(target):
        return api(f"/rooms/{quote(target, safe='')}/state/m.room.avatar/",
                   alice["access_token"]).get("url")

    page = new_page(browser, PHONE)
    login(page, user, password)
    viewer = new_page(browser, PHONE)
    login(viewer, other, other_password)
    lobby = f"{web}/{quote(space_id, safe='')}/lobby/"
    settings = f"{web}/home/{quote(room_id, safe='')}/settings/"
    for target, url, title, label, colors in (
            (space_id, lobby, "Photo space", "Space photo", ((38, 110, 116), (240, 190, 90))),
            (room_id, settings, "Room settings", "Room photo", ((90, 120, 190), (60, 140, 90)))):
        for screen in (page, viewer):
            open_past_device_prompt(screen, url, screen.get_by_role("banner").get_by_role(
                "heading", name=title, exact=True))
        picture = "img"  # initials are text, so one more picture is the photo
        change = page.get_by_role("button", name="Change photo", exact=True)
        expect(change).to_be_visible(timeout=30000)
        wait_settled(change)
        assert_touch_target(page, change)
        expect(viewer.get_by_role("button", name="Change photo", exact=True)).to_have_count(0)
        before = viewer.locator(picture).count()

        change.click()
        sheet = page.get_by_role("dialog", name=label)
        expect(sheet.get_by_role("button", name="Choose a photo", exact=True)).to_be_visible()
        # There is nothing to remove yet.
        expect(sheet.get_by_role("button", name="Remove photo", exact=True)).to_have_count(0)
        with page.expect_file_chooser() as chooser:
            sheet.get_by_role("button", name="Choose a photo", exact=True).click()
        chooser.value.set_files({"name": "photo.png", "mimeType": "image/png",
                                 "buffer": photo_png(*colors)})
        expect(sheet).to_have_count(0)
        poll_api(lambda: (saved(target) or "").startswith("mxc://"), "the photo was not saved")
        expect(change).to_be_visible(timeout=30000)
        # Everyone in the room sees it without reloading.
        expect(viewer.locator(picture)).to_have_count(before + 1, timeout=30000)
        assert_native_settings(page) if target == room_id else assert_no_desktop_chrome(page)
        shots_light_and_dark(page, "room-photos-" + ("space" if target == space_id else "room"))

        change.click()
        shot(page, "room-photos-sheet.png")
        sheet.get_by_role("button", name="Remove photo", exact=True).click()
        confirm = page.get_by_role("dialog", name="Remove this photo?")
        confirm.get_by_role("button", name="Remove", exact=True).click()
        expect(confirm).to_have_count(0, timeout=30000)
        poll_api(lambda: not saved(target), "the photo was not removed")
        expect(viewer.locator(picture)).to_have_count(before, timeout=30000)
    page.context.close()
    viewer.context.close()
    print("Room and space photos: chosen, seen by another member, removed, and not offered "
          "without the power level.", flush=True)


def call_button(browser):
    """The call button at the top of a room: it offers video or voice when the server announces a
    call service, and the room's menu says why when there is none. The announcement is a fixture;
    phone_call_smoke.py makes real calls."""
    (user, password), (other, other_password) = users
    alice, bob = api_login(user, password), api_login(other, other_password)
    room_id = room_by_alias(alice, "phone-smoke-calls", {
        "name": "calls", "preset": "public_chat",
        "power_level_content_override": {"events": {"org.matrix.msc3401.call.member": 0}}})
    room = quote(room_id, safe="")
    api(f"/join/{room}", bob["access_token"], {})
    for announced in (False, True):
        page = new_page(browser, PHONE, service_workers="block")
        info = {"m.homeserver": {"base_url": hs}}
        if announced:
            info["org.matrix.msc4143.rtc_foci"] = [
                {"type": "livekit", "livekit_service_url": "https://calls.example.org"}]
        answer = json.dumps(info)
        page.context.route("**/.well-known/matrix/client", lambda route: route.fulfill(
            body=answer, content_type="application/json",
            headers={"Access-Control-Allow-Origin": "*"}))
        login(page, user, password)
        bar = page.get_by_role("banner")
        more = bar.get_by_role("button", name="More options", exact=True)
        open_past_device_prompt(page, f"{web}/home/{room}/", more)
        start = bar.get_by_role("button", name="Start a call", exact=True)
        if announced:
            expect(start).to_be_visible(timeout=30000)
            assert_touch_target(page, start)
            shots_light_and_dark(page, "call-button")
            start.click()
            sheet = page.get_by_role("dialog", name="Start a call")
            expect(sheet.get_by_role("button", name="Video call", exact=True)).to_be_visible()
            expect(sheet.get_by_role("button", name="Voice call", exact=True)).to_be_visible()
            shot(page, "call-sheet.png")
        else:
            more.click()
            menu = page.get_by_role("dialog", name="calls")
            expect(menu.get_by_text("Start a call", exact=True)).to_be_visible(timeout=30000)
            expect(menu.get_by_text("This server can't host calls yet.", exact=True)).to_be_visible()
            shot(page, "call-unavailable.png")
            expect(start).to_have_count(0)
        page.context.close()
    print("Call button: video or voice when the server has calls, and the reason when it "
          "doesn't.", flush=True)


def roles_permissions(browser):
    """Roles and permissions on the phone: a role given from the list and from a profile, the
    question before one that can't be taken back, a permission changed and all reset, and a
    member without the level who only sees who has what. Everything is read back from the server."""
    (user, password), (other, other_password) = users
    alice, bob = api_login(user, password), api_login(other, other_password)
    # Version 11, where the owner is an Admin among others. In the space, of the server's own
    # version, newer ones put its creator above every role.
    room_id = room_by_alias(alice, "phone-smoke-roles-v11", {
        "name": "roles", "preset": "public_chat", "room_version": "11"})
    space_id = room_by_alias(alice, "phone-smoke-roles-space", {
        "name": "Roles space", "preset": "private_chat", "creation_content": {"type": "m.space"}})
    room = quote(room_id, safe="")
    api(f"/join/{room}", bob["access_token"], {})
    levels_path = f"/rooms/{room}/state/m.room.power_levels/"

    def levels():
        return api(levels_path, alice["access_token"])

    def bob_steps_down():
        """Bob is a member again. An Admin does it himself: no one can lower an equal."""
        current = levels()
        had = current["users"].get(bob["user_id"], 0)
        if had > 0:
            current["users"][bob["user_id"]] = 0
            api(levels_path, (bob if had == 100 else alice)["access_token"], current, method="PUT")

    bob_steps_down()
    api(levels_path, alice["access_token"],
        {**levels(), "users": {alice["user_id"]: 100}, "ban": 50}, method="PUT")

    def row(page, name):
        return page.get_by_role("button", name=re.compile("^" + re.escape(name)))

    page = new_page(browser, PHONE)
    login(page, user, password)
    open_past_device_prompt(page, f"{web}/home/{room}/settings/", row(page, "Roles and permissions"))
    row(page, "Roles and permissions").click()
    page.wait_for_url("**/settings/roles/")
    heading = page.get_by_role("banner").get_by_role("heading", name="Roles and permissions")
    expect(heading).to_be_visible(timeout=30000)
    wait_settled(heading)
    assert_native_settings(page)
    expect(row(page, "Moderator")).to_contain_text("No one yet")
    expect(row(page, "Admin").first).to_contain_text("1 member")
    shots_light_and_dark(page, "roles-screen")

    # Moderator is given at once, from the role.
    row(page, "Moderator").click()
    sheet = page.get_by_role("dialog", name="Moderator")
    sheet.get_by_role("button", name="Give this role to someone", exact=True).click()
    sheet.get_by_role("textbox", name="Find a member", exact=True).fill(bob["user_id"])
    shot(page, "roles-give.png")
    sheet.get_by_role("button", name=re.compile(re.escape(bob["user_id"]))).click()
    poll_api(lambda: levels()["users"].get(bob["user_id"]) == 50, "Bob did not become Moderator")
    expect(row(page, "Moderator")).to_contain_text("1 member", timeout=30000)

    # One's own level can't be taken back, so it asks.
    row(page, "Moderator").click()
    sheet.get_by_role("button", name=re.compile(re.escape(bob["user_id"]))).click()
    picker = page.get_by_role("dialog", name=re.compile("^Role of "))
    expect(picker.get_by_role("radio", name="Moderator", exact=True)).to_be_checked()
    shot(page, "roles-picker.png")
    picker.get_by_role("radio", name="Admin", exact=True).click()
    question = page.get_by_role("dialog", name="Give this person your role?")
    expect(question).to_be_visible()
    assert levels()["users"][bob["user_id"]] == 50
    shot(page, "roles-question.png")
    question.get_by_role("button", name="Give role", exact=True).click()
    poll_api(lambda: levels()["users"].get(bob["user_id"]) == 100, "Bob did not become Admin")
    expect(row(page, "Admin").first).to_contain_text("2 members", timeout=30000)
    row(page, "Admin").first.click()
    admins = page.get_by_role("dialog", name="Admin")
    expect(admins.get_by_text(bob["user_id"], exact=True)).to_be_visible()
    expect(admins.get_by_role("button", name=re.compile(re.escape(bob["user_id"])))).to_have_count(0)
    page.go_back()
    expect(admins).to_have_count(0)

    # A permission, then all of them back.
    ban = row(page, "Ban people")
    expect(ban).to_contain_text("Moderator and above")
    ban.click()
    choices = page.get_by_role("dialog", name="Ban people")
    shot(page, "roles-permission.png")
    choices.get_by_role("radio", name="Admin", exact=True).click()
    poll_api(lambda: levels()["ban"] == 100, "the permission was not saved")
    expect(ban).not_to_contain_text("and above", timeout=30000)
    row(page, "Reset permissions").click()
    reset = page.get_by_role("dialog", name="Reset the permissions?")
    reset.get_by_role("button", name="Reset permissions", exact=True).click()
    expect(reset).to_have_count(0, timeout=30000)
    after = levels()
    assert after["ban"] == 50 and after["users"][bob["user_id"]] == 100, after

    # From a person's profile.
    bob_steps_down()
    page.goto(f"{web}/home/{room}/info/")
    copy_id = page.get_by_role("button", name=re.compile(re.escape(room_id)))
    expect(copy_id).to_contain_text("Room ID", timeout=60000)
    copy_id.click()
    expect(copy_id).to_contain_text("Copied")
    page.get_by_role("region", name="People").get_by_role("button").filter(
        has_text=re.compile(other)).first.click(timeout=60000)
    page.get_by_role("button", name="Role: Member", exact=True).click(timeout=30000)
    picker.get_by_role("radio", name="Moderator", exact=True).click()
    poll_api(lambda: levels()["users"].get(bob["user_id"]) == 50, "the profile gave no role")
    bob_steps_down()

    # The space has its own.
    page.goto(f"{web}/{quote(space_id, safe='')}/lobby/")
    row(page, "Roles and permissions").click(timeout=60000)
    expect(page.get_by_text("These roles are for the space itself.", exact=False)).to_be_visible()
    expect(row(page, "Add and remove rooms")).to_be_visible()
    assert_native_settings(page)
    shot(page, "roles-space.png")
    page.context.close()

    # Without the level everything is there to read and nothing to change.
    viewer = new_page(browser, PHONE)
    login(viewer, other, other_password)
    open_past_device_prompt(viewer, f"{web}/home/{room}/settings/roles/",
                            viewer.get_by_text("Ban people", exact=True))
    expect(row(viewer, "Ban people")).to_have_count(0)
    expect(row(viewer, "Reset permissions")).to_have_count(0)
    row(viewer, "Moderator").click()
    expect(viewer.get_by_role("dialog", name="Moderator")).to_be_visible()
    expect(viewer.get_by_role("button", name="Give this role to someone")).to_have_count(0)
    viewer.context.close()
    print("Roles and permissions: given from the list and a profile, asked where it can't be "
          "taken back, a permission changed and reset, the space's own, and read-only for a "
          "member.", flush=True)


class FakeCalendars:
    """A Gateway with Google and Outlook to connect, one agent, and an agenda of some days."""

    CODE = "ABCD2345"
    SIGN_IN = web + "/config.json?state=one"  # any page: only its address matters

    def __init__(self, room_id, agent, connected=()):
        self.room_id = room_id
        self.agent = agent
        self.connected = set(connected)
        self.expired = set()
        self.unavailable = []
        self.empty = False
        self.refuse_send = None
        self.requests = []
        self.words = {
            "planning": "Sprint planning", "place": "Room 2", "client": "Call with the client",
            "review": "Design review", "lunch": "Team lunch", "bistro": "Bistro Azul",
            "holiday": "Company holiday",
            "answer": "You have the design review at 11:00. After it, the day is free.",
        }

    def events(self):
        now = datetime.now().replace(second=0, microsecond=0)
        today = now.replace(hour=0, minute=0)

        def event(service, title, start, end, **more):
            return {"service": service, "title": title, "place": "", "free": False,
                    "tentative": False, "start": start.astimezone().isoformat(),
                    "end": end.astimezone().isoformat(), **more}

        def at(day, hour, minute=0):
            return today + timedelta(days=day, hours=hour, minutes=minute)

        words = self.words
        found = [
            # Going on whenever this runs.
            # Ends today, or close to midnight it would be on two days.
            event("google", words["planning"], now - timedelta(minutes=30),
                  min(now + timedelta(minutes=30), at(1, 0)), place=words["place"]),
            event("outlook", words["client"], at(1, 9, 30), at(1, 10), tentative=True),
            event("google", words["review"], at(1, 11), at(1, 12)),
            {"service": "google", "title": words["holiday"], "place": "", "free": True,
             "tentative": False, "first_day": at(3, 0).date().isoformat(),
             "last_day": at(3, 0).date().isoformat()},
            event("outlook", words["lunch"], at(4, 12, 30), at(4, 14), place=words["bistro"]),
        ]
        if self.empty:
            return []
        ready = self.connected - self.expired - set(self.unavailable)
        return [each for each in found if each["service"] in ready]

    def calendars(self):
        return [{"service": service, "connected": service in self.connected,
                 "sign_in_again": service in self.expired} for service in ("google", "outlook")]

    def __call__(self, route):
        request = route.request
        path = unquote(request.url.split("/rimpo-gateway/v1/workspace", 1)[-1].split("?")[0])
        body = request.post_data_json if request.post_data else None
        self.requests.append((request.method, path, body))
        ask = f"/rooms/{self.room_id}/calendar/"
        if path == "/calendars":
            route.fulfill(json=self.calendars())
        elif path == "/calendars/events":
            route.fulfill(json={"version": 1, "events": self.events(), "more": False,
                                "unavailable": self.unavailable, "calendars": self.calendars()})
        elif path.endswith("/sign-in"):
            route.fulfill(json={"url": self.SIGN_IN})
        elif path.endswith("/code"):
            typed = body["code"].replace("-", "").upper()
            if typed != self.CODE:
                route.fulfill(status=422, json={"detail": "wrong or expired code"})
                return
            self.connected.add(path.split("/")[2])
            self.expired.discard(path.split("/")[2])
            route.fulfill(status=204)
        elif request.method == "DELETE":
            self.connected.discard(path.split("/")[2])
            route.fulfill(json={"revoked": True})
        elif path == "/directory/agents":
            route.fulfill(json=[{"id": "planner", "name": "Planner", "matrixUserId": self.agent,
                                 "description": "", "provider": "anthropic",
                                 "model": "claude", "roomIds": [self.room_id]}])
        elif path == ask + "question":
            route.fulfill(json={"version": 1, "id": "a" * 64, "provider": "anthropic",
                                "events": self.events(), "more": False})
        elif path == ask + "a" * 64 + "/send":
            if self.refuse_send:
                status, detail = self.refuse_send
                route.fulfill(status=status, json={"detail": detail})
                return
            route.fulfill(json={
                "version": 1, "provider": "anthropic", "model": "claude",
                "points": [{"text": self.words["answer"],
                            "events": [e for e in self.events()
                                       if e["title"] == self.words["review"]]}]})
        else:
            route.fulfill(status=403 if path == "/agents" else 200, json=[])


def status(browser):
    """What a person is doing, beside their name: set by hand, in an event of their calendar and
    in a call. The other person reads it from the server's presence."""
    (user, password), (other, other_password) = users[0], users[1]
    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    account, reader = api_login(user, password), api_login(other, other_password)
    me, them = account["user_id"], reader["user_id"]
    token, theirs = account["access_token"], reader["access_token"]
    room_id = api("/createRoom", token, {
        "is_direct": True, "preset": "trusted_private_chat", "invite": [them]})["room_id"]
    api(f"/join/{quote(room_id)}", theirs, {})
    for who, whom, key in ((me, them, token), (them, me, theirs)):
        path = f"/user/{quote(who)}/account_data/m.direct"
        try:
            direct = api(path, key)
        except urllib.error.HTTPError:
            direct = {}
        # Only this room, so that the name leads to one row.
        api(path, key, {**direct, whom: [room_id]}, "PUT")
    api(f"/rooms/{quote(room_id)}/send/m.room.message/{stamp}", token,
        {"msgtype": "m.text", "body": f"Talk later {stamp}"}, "PUT")
    api(f"/user/{quote(me)}/account_data/com.rimpo.status", token, {}, "PUT")

    def set_elsewhere(**content):
        for _ in range(60):
            try:
                api(f"/presence/{quote(me)}/status", token, {"presence": "online", **content}, "PUT")
                return
            except urllib.error.HTTPError as error:
                if error.code != 429:
                    raise
                time.sleep(0.5)
        raise AssertionError("the server takes no status")

    set_elsewhere()
    member = f"/rooms/{quote(room_id)}/state/org.matrix.msc3401.call.member/{quote('_' + me + '_TEST_m.call')}"

    def said(expected):
        # The server takes one change of presence every ten seconds, syncs included.
        for _ in range(160):
            found = api(f"/presence/{quote(me)}/status", theirs).get("status_msg")
            if found == expected:
                return
            page.wait_for_timeout(250)
        raise AssertionError(f"the status is {found!r}, not {expected!r}")

    gateway = FakeCalendars(room_id, "@planner:" + me.split(":", 1)[1], connected=("google",))
    page = new_page(browser, PHONE, client_config=config, touch=True)
    page.context.route("**/rimpo-gateway/**", gateway)
    login(page, user, password)
    row = page.get_by_role("button", name=re.compile("^Status"))
    open_past_device_prompt(page, f"{web}/settings/account/", row)
    said("📅 In a meeting")

    # A status by hand takes its place, with an end that can be chosen.
    row.click()
    dialog = page.get_by_role("dialog")
    expect(dialog.get_by_role("switch", name=re.compile("^Say when I’m in a call"))).to_be_checked()
    page.wait_for_timeout(400)
    shot(page, "status-editor-phone.png")
    dialog.get_by_role("button", name=re.compile("^Lunch")).click()
    expect(dialog.get_by_role("textbox")).to_have_value("Lunch")
    dialog.get_by_role("button", name=re.compile("^Clear after")).click()
    dialog.get_by_role("radio", name="4 hours").click()
    expect(dialog.get_by_role("button", name=re.compile("4 hours$"))).to_be_visible()
    dialog.get_by_role("button", name="Emoji").click()
    page.wait_for_timeout(300)
    shot(page, "status-emoji-phone.png")
    dialog.get_by_role("button", name="🎯").click()
    shot(page, "status-words-phone.png")
    dialog.get_by_role("button", name="Save").click()
    expect(dialog).to_have_count(0)
    said("🎯 Lunch")
    expect(row).to_contain_text("🎯 Lunch")

    # A call, on any device, comes first; after it the status is back.
    api(member, token, {"application": "m.call", "call_id": "", "scope": "m.room",
                        "device_id": "TEST", "expires": 600000}, "PUT")
    said("☎️ In a call")

    # The other person sees it wherever the name is.
    for viewport, scheme in ((PHONE, "light"), (DESKTOP, "dark")):
        phone = viewport is PHONE
        size = "phone" if phone else "desktop"
        seen = new_page(browser, viewport, color_scheme=scheme, touch=phone)
        login(seen, other, other_password)
        emoji = seen.locator("[data-person-status]").first
        open_past_device_prompt(seen, f"{web}/direct/", emoji)
        expect(emoji).to_have_text("☎️")
        expect(emoji).to_have_accessible_name("In a call")
        shot(seen, f"status-list-{size}.png")
        seen.goto(f"{web}/direct/{quote(room_id)}/")
        message = seen.get_by_text(f"Talk later {stamp}").last
        expect(message).to_be_visible(timeout=30000)
        expect(seen.get_by_text("☎️ In a call").first).to_be_visible()
        seen.wait_for_timeout(500)
        shot(seen, f"status-room-{size}.png")
        if not phone:
            api(member, token, {}, "PUT")
            expect(seen.get_by_text("🎯 Lunch").first).to_be_visible(timeout=40000)
        seen.context.close()
    said("🎯 Lunch")

    # Taking it away leaves the event; turning that off leaves nothing.
    row.click()
    dialog.get_by_role("button", name="Clear status").click()
    expect(dialog).to_have_count(0)
    said("📅 In a meeting")
    page.wait_for_timeout(300)
    row.click()
    dialog.get_by_role("switch", name=re.compile("^Say when I’m in a meeting")).click()
    said(None)

    # What another Matrix app set stays when rimpo starts.
    set_elsewhere(status_msg="Set elsewhere")
    page.reload()
    expect(row).to_be_visible(timeout=60000)
    page.wait_for_timeout(3000)
    said("Set elsewhere")
    page.context.close()
    print("Status: by hand, in an event and in a call, read by another person.")


def my_day(browser):
    """The person's day: a task and an appointment made there, time kept for the task, a page of
    notes read on another device, and saved messages. Nothing of it is readable in the account."""
    user, password = users[0]
    account = api_login(user, password)
    token, me = account["access_token"], quote(account["user_id"], safe="")
    lists = ("my_tasks", "task_slots", "appointments", "note_pages", "saved_messages")

    def stored(kind):
        try:
            return api(f"/user/{me}/account_data/com.rimpo.{kind}", token).get("items", [])
        except urllib.error.HTTPError:
            return []

    def clear():
        for kind in lists:
            api(f"/user/{me}/account_data/com.rimpo.{kind}", token, {}, "PUT")

    clear()
    forget_notes(account)
    room_id = api("/createRoom", token, {"name": f"Fair {stamp}"})["room_id"]
    told = f"The stand is number 12 {stamp}"
    event_id = api(f"/rooms/{quote(room_id)}/send/m.room.message/{uuid.uuid4().hex}", token,
                   {"msgtype": "m.text", "body": told}, "PUT")["event_id"]
    api(f"/user/{me}/account_data/com.rimpo.saved_messages", token, {"version": 1, "items": [
        {"room_id": room_id, "event_id": event_id, "saved_ts": int(time.time() * 1000)}]}, "PUT")

    # Morning on both devices, so that there is free time today whenever this runs.
    morning = datetime.now().replace(hour=9, minute=5, second=0, microsecond=0)
    phone = new_page(browser, PHONE, touch=True)
    desktop = new_page(browser, DESKTOP)
    for page in (phone, desktop):
        page.clock.install(time=morning)
        login(page, user, password)

    # The fourth tab. Its views share one header, and going between them adds no steps back.
    parts = phone.get_by_role("navigation", name="Parts of My day")
    open_past_device_prompt(phone, f"{web}/home/", phone.get_by_role("navigation", name="Primary"))
    phone.get_by_role("navigation", name="Primary").get_by_role(
        "link", name="My day", exact=True).click()
    expect(phone.get_by_role("heading", name="My day", exact=True)).to_be_visible(timeout=30000)
    here = history_index(phone)
    for name in ("Tasks", "Agenda", "Notes", "Saved", "Today"):
        link = parts.get_by_role("link", name=name, exact=True)
        assert_touch_target(phone, link)
        link.click()
        expect(link).to_have_attribute("aria-current", "page")
    assert history_index(phone) == here, "a view added a step back"

    # A task in one line, with its day and room.
    quick = f"Print the badges {stamp}"
    open_past_device_prompt(desktop, f"{web}/day/tasks/",
                            desktop.get_by_role("combobox", name="Add a task"))
    desktop.get_by_role("combobox", name="Add a task").fill(f"{quick} today #fair {stamp}")
    desktop.keyboard.press("Enter")
    row = desktop.get_by_role("region", name="Today", exact=True).get_by_role(
        "listitem").filter(has_text=quick)
    expect(row).to_contain_text(f"#Fair {stamp}", timeout=30000)
    poll_api(lambda: len(stored("my_tasks")) == 1, "the task is not on the list")

    # Time kept for it, from the day itself.
    phone.goto(web + "/day/")
    phone.get_by_role("button", name=re.compile("^Reserve")).first.click(timeout=60000)
    sheet = phone.get_by_role("dialog", name="Reserve for a task")
    sheet.get_by_role("button", name=re.compile(re.escape(quick))).click(timeout=30000)
    line = phone.get_by_role("region", name="Your day by the hour")
    expect(line).to_contain_text("Time reserved for the task", timeout=30000)
    poll_api(lambda: len(stored("task_slots")) == 1, "the time is not kept")
    [slot] = stored("task_slots")
    assert slot["end_ts"] - slot["start_ts"] == 3600_000, slot
    shots_light_and_dark(phone, "my-day-phone-today")

    # From its time to the task and back. What is done there is said in the sheet, with its undoing.
    phone.get_by_role("button", name=f"More about {quick}").click()
    phone.get_by_role("button", name="Open task", exact=True).click()
    task = phone.get_by_role("dialog", name="Task", exact=True)
    task.get_by_role("button", name=re.compile("^Due date")).click()
    phone.get_by_role("dialog", name="Due date").get_by_role(
        "radio", name=re.compile("^Tomorrow")).click()
    undo = task.get_by_role("button", name="Undo", exact=True)
    undo.click(timeout=30000)
    expect(undo).to_have_count(0)
    phone.go_back()
    expect(phone.get_by_role("dialog", name="Time reserved for the task")).to_be_visible()
    phone.wait_for_timeout(400)
    phone.go_back()
    expect(phone.get_by_role("dialog")).to_have_count(0)

    # An appointment, on the other device too, and its undoing.
    desktop.goto(web + "/day/agenda/")
    desktop.get_by_role("button", name="New appointment").click(timeout=60000)
    dialog = desktop.get_by_role("dialog", name="New appointment")
    meeting = f"Dentist {stamp}"
    dialog.get_by_label("Name", exact=True).fill(meeting)
    dialog.get_by_role("button", name="Create", exact=True).click()
    expect(desktop.locator("[data-agenda-event=appointment]")).to_contain_text(meeting,
                                                                              timeout=30000)
    expect(line).to_contain_text(meeting, timeout=30000)
    desktop.goto(web + "/day/")
    expect(desktop.get_by_role("heading", level=1)).to_contain_text(f"{morning:%B} {morning.day}")
    expect(desktop.get_by_role("region", name="Your day by the hour")).to_contain_text(
        meeting, timeout=60000)
    shots_light_and_dark(desktop, "my-day-desktop-today")

    # A page of notes saves itself, and the other device reads it and what changes later.
    title, item = f"Fair checklist {stamp}", f"Book the van {stamp}"
    desktop.get_by_role("button", name="New note").first.click()
    desktop.get_by_role("textbox", name="Title").fill(title, timeout=30000)
    desktop.get_by_role("textbox", name="Note text").click()
    desktop.keyboard.type(f"[] {item}")
    expect(desktop.locator("[data-note-editor]")).to_contain_text("Saved at", timeout=30000)
    poll_api(lambda: len(stored("note_pages")) == 1, "the page is not listed")
    phone.goto(web + "/day/notes/")
    phone.get_by_role("button", name=re.compile(re.escape(title))).or_(
        phone.get_by_role("link", name=re.compile(re.escape(title)))).first.click(timeout=60000)
    editor = phone.locator("[data-note-editor]")
    expect(editor).to_contain_text(item, timeout=30000)
    check = editor.get_by_role("checkbox")
    check.click()
    expect(desktop.locator("[data-note-editor]").get_by_role("checkbox")).to_be_checked(
        timeout=30000)
    shots_light_and_dark(phone, "my-day-phone-note")
    phone.go_back()
    expect(parts).to_be_visible(timeout=30000)
    assert set(stored("note_pages")[0]) == {"room_id", "event_id"}, stored("note_pages")

    # Saved messages open where they were said.
    parts.get_by_role("link", name="Saved", exact=True).click()
    expect(phone.locator("[data-day=saved]").get_by_text(told)).to_be_visible(timeout=30000)
    phone.get_by_role("button", name="Open in conversation").click()
    phone.wait_for_url(re.compile("/" + re.escape(quote(event_id, safe="")) + "/?$"))
    phone.go_back()
    expect(parts.get_by_role("link", name="Saved", exact=True)).to_have_attribute(
        "aria-current", "page", timeout=30000)

    # The page and the appointment are in the same room as Messages to myself, and not said there.
    desktop.goto(web + "/direct/")
    desktop.get_by_role("link", name="Messages to myself", exact=True).click(timeout=30000)
    expect(desktop.get_by_text("Keep ideas, links, photos and files here")).to_be_visible(
        timeout=30000)
    desktop.wait_for_timeout(3000)
    for hidden in (title, meeting):
        expect(desktop.get_by_text(hidden)).to_have_count(0)

    # The account's lists hold IDs and times, and the notes room is encrypted.
    kept = json.dumps([stored(kind) for kind in lists])
    for text in (quick, meeting, title, item, told):
        assert text not in kept, f"readable in the account: {text}"
    _, notes = notes_rooms(account)
    chunk = api(f"/rooms/{quote(notes)}/messages?dir=b&limit=50", token)["chunk"]
    assert stamp not in json.dumps(chunk), "a note or appointment reached the server unencrypted"

    for page in (phone, desktop):
        page.context.close()
    clear()
    forget_notes(account)
    leave_and_forget(account, room_id)
    print("My day: a task with its day and room, time kept for it, an appointment and a page of "
          "notes on two devices, and saved messages.", flush=True)


def note_writing(browser):
    """Writing a page on a phone: the cursor stays where it was put while the page saves itself,
    its bars clear the system's and the keyboard, and it is not said again in Direct."""
    user, password = users[0]
    account = api_login(user, password)
    token, me = account["access_token"], quote(account["user_id"], safe="")
    lists = ("my_tasks", "note_pages")

    def pages():
        try:
            return api(f"/user/{me}/account_data/com.rimpo.note_pages", token).get("items", [])
        except urllib.error.HTTPError:
            return []

    def clear():
        for kind in lists:
            api(f"/user/{me}/account_data/com.rimpo.{kind}", token, {}, "PUT")
        forget_notes(account)

    clear()
    phone = new_page(browser, PHONE, touch=True)
    login(phone, user, password)
    open_past_device_prompt(phone, f"{web}/day/notes/", phone.get_by_role("button", name="New note"))
    expect(phone.get_by_role("button", name=re.compile("^Messages"))).to_have_count(0)
    phone.get_by_role("button", name="New note").click()
    editor = phone.locator("[data-note-editor]")
    title = editor.get_by_role("textbox", name="Title")
    text = editor.get_by_role("textbox", name="Note text")

    # The first save gives the page its address; neither field loses the cursor or a letter.
    expect(title).to_be_focused(timeout=30000)
    phone.keyboard.type("Trip")
    text.tap()
    phone.keyboard.type("Passport", delay=60)
    # No other key: moving in the title would hide a cursor that is taken away while it saves.
    title.tap()
    phone.wait_for_timeout(4000)
    poll_api(lambda: len(pages()) == 1, "the page is not listed")
    expect(editor).to_contain_text("Saved at", timeout=30000)
    phone.wait_for_url(lambda url: "/notes/new" not in url)
    expect(title).to_be_focused()
    phone.keyboard.type(f" to Rio {stamp}")
    expect(title).to_have_value(f"Trip to Rio {stamp}")
    expect(text).to_have_text("Passport")
    # Under the last line is a place to write too.
    text.tap(position={"x": 40, "y": text.bounding_box()["height"] - 20})
    phone.keyboard.press("End")
    phone.keyboard.type(" and tickets")
    expect(text).to_have_text("Passport and tickets")

    # A page is only a page: it offers no task, with or without a selection.
    for _ in range(7):
        phone.keyboard.press("Shift+ArrowLeft")
    phone.wait_for_timeout(500)
    expect(editor.get_by_role("toolbar").get_by_role("button")).to_have_count(5)
    expect(editor.get_by_role("button", name="Create task")).to_have_count(0)

    # Enter on an Android keyboard: known only by what it writes. It goes on to the text.
    title.tap()
    phone.keyboard.press("End")
    phone.context.new_cdp_session(phone).send(
        "Input.dispatchKeyEvent", {"type": "char", "text": "\r", "key": "Unidentified"})
    expect(text).to_be_focused()
    expect(title).to_have_value(f"Trip to Rio {stamp}")

    # The bars clear the system's, and the tools stay over the keyboard.
    phone.evaluate("""() => { const s = document.documentElement.style;
        s.setProperty('--rimpo-inset-top', '35px'); s.setProperty('--rimpo-inset-bottom', '16px'); }""")
    back_box = editor.get_by_role("button", name="Back").bounding_box()
    assert back_box["y"] >= 35, back_box
    tools = editor.get_by_role("toolbar").get_by_role("button", name="Bold")
    box = tools.bounding_box()
    assert box["y"] + box["height"] <= PHONE["height"] - 16, box
    phone.evaluate("document.documentElement.style.setProperty('--rimpo-inset-ime', '300px')")
    box = tools.bounding_box()
    assert box["y"] + box["height"] <= PHONE["height"] - 300, box
    shot(phone, "note-keyboard.png")

    # A long page: the line being written is in view, over the keyboard, and so is one near the
    # end of the page that was chosen before the keyboard opened.
    def line_is_over_tools(what):
        phone.wait_for_timeout(500)
        line = phone.evaluate("""() => { const { anchorNode: node } = getSelection();
            const { top, bottom } = node.parentElement.getBoundingClientRect();
            return { top, bottom }; }""")
        top = editor.get_by_role("toolbar").bounding_box()["y"]
        header = editor.locator("header").bounding_box()
        assert header["y"] + header["height"] <= line["top"] < line["bottom"] <= top, (
            what, line, top)

    phone.keyboard.press("End")
    for number in range(30):
        phone.keyboard.press("Enter")
        phone.keyboard.type(f"Line {number}")
    line_is_over_tools("written")
    phone.evaluate("document.activeElement.blur()")
    phone.evaluate("document.documentElement.style.removeProperty('--rimpo-inset-ime')")
    phone.wait_for_timeout(300)
    phone.touchscreen.tap(60, tools.bounding_box()["y"] - 30)
    phone.evaluate("document.documentElement.style.setProperty('--rimpo-inset-ime', '300px')")
    line_is_over_tools("chosen")
    phone.evaluate("document.documentElement.style.removeProperty('--rimpo-inset-ime')")
    expect(editor).to_contain_text("Saved at", timeout=30000)

    # The page is in My day only. What was written to oneself is in Direct.
    phone.goto(web + "/direct/")
    row = phone.get_by_role("button", name=re.compile("^Messages to myself"))
    expect(row).to_contain_text("only for you", timeout=30000)
    row.click()
    composer = phone.locator("[contenteditable=true]").filter(has_text="Write to yourself")
    composer.click(timeout=30000)
    phone.keyboard.type(f"Call the hotel {stamp}")
    phone.get_by_role("button", name="Send", exact=True).click()
    expect(phone.get_by_text(f"Call the hotel {stamp}").last).to_be_visible(timeout=30000)
    expect(phone.get_by_text("Passport")).to_have_count(0)
    # Read again from the start, once it is sent, it still isn't there.
    phone.wait_for_timeout(3000)
    phone.reload()
    expect(phone.get_by_text(f"Call the hotel {stamp}").last).to_be_visible(timeout=30000)
    phone.wait_for_timeout(1500)
    expect(phone.get_by_text("Passport")).to_have_count(0)
    shot(phone, "note-not-in-direct.png")
    phone.context.close()
    clear()
    print("Notes: the cursor stays in the title or the text through saves, bars clear the "
          "system's and the keyboard, and pages stay out of Messages to myself.", flush=True)



def note_safety(browser):
    """No text of a page is lost: written on two devices at once, without a network, with the app
    closed before it was saved, or deleted by mistake."""
    user, password = users[0]
    account = api_login(user, password)
    token, me = account["access_token"], quote(account["user_id"], safe="")

    def pages():
        try:
            return api(f"/user/{me}/account_data/com.rimpo.note_pages", token).get("items", [])
        except urllib.error.HTTPError:
            return []

    def clear():
        api(f"/user/{me}/account_data/com.rimpo.note_pages", token, {}, "PUT")
        forget_notes(account)

    clear()
    phone = new_page(browser, PHONE, touch=True)
    login(phone, user, password)
    desktop = new_page(browser, DESKTOP)
    login(desktop, user, password)
    new_button = phone.get_by_role("button", name="New note")
    open_past_device_prompt(phone, f"{web}/day/notes/", new_button)

    def title(page):
        return page.get_by_role("textbox", name="Title")

    def saved(page):
        return page.locator("[data-note-state=saved]")

    def listed(page, name):
        return page.locator("[data-note]").filter(has_text=name)

    # Both devices change the page before either hears of the other.
    base, ours, theirs = (f"{name} {stamp}" for name in ("Draft", "Phone", "Computer"))
    new_button.click()
    title(phone).fill(base)
    poll_api(lambda: len(pages()) == 1, "the page is not listed")
    desktop.goto(f"{web}/day/notes/")
    expect(title(desktop)).to_have_value(base, timeout=30000)
    title(phone).fill(ours)
    title(desktop).fill(theirs)
    poll_api(lambda: len(pages()) == 2, "one of the texts was overwritten")
    told = "changed on two devices at once"
    poll_api(lambda: phone.get_by_text(told).count() + desktop.get_by_text(told).count(),
             "nobody was told of the two texts")
    for name in (ours, theirs):
        expect(listed(desktop, name)).to_have_count(1, timeout=30000)
    desktop.context.close()

    # Deleting takes it out of the list at once, and taking that back brings it at once.
    phone.get_by_role("button", name="Back", exact=True).click()
    listed(phone, ours).click()
    phone.get_by_role("button", name="Delete note").click()
    expect(listed(phone, ours)).to_have_count(0)
    phone.get_by_role("button", name="Undo").click()
    expect(title(phone)).to_have_value(ours)
    expect(saved(phone)).to_be_visible(timeout=30000)
    phone.get_by_role("button", name="Back", exact=True).click()
    expect(listed(phone, ours)).to_have_count(1)

    # Without a network the page is in the list and says so, and the next new one is empty.
    unsent = f"Underground {stamp}"
    context = phone.context
    context.route("**/send/**", lambda route: route.abort())
    new_button.click()
    title(phone).fill(unsent)
    expect(phone.locator("[data-note-state=failed]")).to_be_visible(timeout=30000)
    phone.get_by_role("button", name="Back", exact=True).click()
    expect(listed(phone, unsent)).to_contain_text("Not saved yet")
    new_button.click()
    expect(title(phone)).to_have_value("")
    # The app closes; it is sent when it opens again, on any screen.
    phone.close()
    context.unroute("**/send/**")
    phone = context.new_page()
    phone.goto(f"{web}/home/")
    # Its simulated settings are only answered while Playwright waits.
    expect(phone.get_by_role("link", name="My day")).to_be_visible(timeout=60000)
    poll_api(lambda: len(pages()) == 3, "the text was lost with the app")
    phone.goto(f"{web}/day/notes/")
    expect(listed(phone, unsent)).to_have_count(1, timeout=30000)

    # A page that isn't there has a way back.
    phone.goto(f"{web}/day/notes/$gone/")
    expect(phone.get_by_text("isn’t here anymore")).to_be_visible(timeout=30000)
    phone.get_by_role("button", name="Back", exact=True).click()
    expect(listed(phone, unsent)).to_be_visible()

    context.close()
    clear()
    print("Notes: nothing written is lost on two devices, without a network, or with the app "
          "closed, and deleting can be undone at once.", flush=True)


# While `window.__slow` is on, sync brings nothing and account data takes 1.5 s each way.
SLOW_SERVER = """(() => {
    const plain = window.fetch;
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    window.fetch = async (...args) => {
        const url = String(args[0]?.url ?? args[0]);
        const answer = await plain(...args);
        if (window.__slow && url.includes('/account_data/')) await wait(1500);
        while (window.__slow && /[/]sync[?]/.test(url)) await wait(200);
        return answer;
    };
})()"""

KEYBOARD = 300


def set_keyboard(page, height):
    """The Android activity doesn't make the page shorter: it only says how much is covered."""
    page.evaluate("height => document.documentElement.style.setProperty("
                  "'--rimpo-inset-ime', `${height}px`)", height)
    page.wait_for_timeout(400)


def assert_over_keyboard(page, locator, what):
    box = locator.bounding_box()
    top = page.viewport_size["height"] - KEYBOARD
    bar = page.evaluate("parseFloat(document.documentElement.style.getPropertyValue("
                        "'--rimpo-inset-top')) || 0")
    assert box["y"] >= bar and box["y"] + box["height"] <= top + 1, f"{what} is covered: {box}"


def assert_keyboard_leaves(page, field, action=None, name=None):
    """With the keyboard open the field typed in is seen, and the main button can be reached."""
    field.click()
    set_keyboard(page, KEYBOARD)
    assert_over_keyboard(page, field, "the field")
    if action:
        action.scroll_into_view_if_needed()
        assert_over_keyboard(page, action, "the main button")
    if name:
        shot(page, name)
    set_keyboard(page, 0)


def phone_agenda(browser):
    """The agenda of a phone without a connected calendar: nothing is cut by the bars, a month
    shows what its days have, an appointment shows at once on a slow server, and sheets stay
    over the keyboard."""
    user, password = users[0]
    account = api_login(user, password)
    token, me = account["access_token"], quote(account["user_id"], safe="")

    def clear():
        for kind in ("my_tasks", "task_slots", "appointments", "reminders"):
            api(f"/user/{me}/account_data/com.rimpo.{kind}", token, {}, "PUT")

    clear()
    forget_notes(account)
    page = new_page(browser, {"width": 360, "height": 780}, touch=True)
    page.add_init_script(SLOW_SERVER)
    page.add_init_script(
        "document.addEventListener('DOMContentLoaded', () => {"
        " const s = document.documentElement.style;"
        " s.setProperty('--rimpo-inset-top', '35px'); s.setProperty('--rimpo-inset-bottom', '16px');"
        " });")
    page.clock.install(time=datetime(2026, 12, 23, 19, 32))
    login(page, user, password)
    agenda_view = page.locator("[data-agenda]")
    open_past_device_prompt(page, f"{web}/day/", page.locator("[data-day-today]"))
    # One sentence says that the day is over.
    expect(page.get_by_text("Nothing else", exact=False)).to_have_count(1)

    page.goto(f"{web}/day/agenda/")
    expect(page.get_by_role("heading", name="Nothing planned for the coming days")).to_be_visible(
        timeout=60000)
    shot(page, "phone-agenda-empty.png")
    dock = page.get_by_role("navigation", name="Primary")

    def view(name):
        page.get_by_role("radio", name=name, exact=True).click()
        page.wait_for_timeout(300)

    def assert_reachable(locator):
        """Scrolled to its end, the last thing is over the floating bar."""
        end = locator.evaluate("""(element) => {
            for (let at = element.parentElement; at; at = at.parentElement) at.scrollTop = 1e6;
            return element.getBoundingClientRect().bottom;
        }""")
        assert end <= dock.bounding_box()["y"], f"{end} is behind the bar"
        locator.evaluate("""(element) => {
            for (let at = element.parentElement; at; at = at.parentElement) at.scrollTop = 0;
        }""")

    # Months of four, five and six weeks fit whole over the bar, and the arrows go between them.
    view("Month")
    month = page.locator("[data-agenda-month]")
    for first, weeks in (("2026-02-01", 4), ("2026-12-01", 5), ("2026-08-01", 6)):
        page.goto(f"{web}/day/agenda/?on={first}")
        cells = month.locator("[data-agenda-day]")
        expect(cells).to_have_count(weeks * 7, timeout=60000)
        last = cells.last.bounding_box()
        assert last["y"] + last["height"] <= dock.bounding_box()["y"], (first, last)
        assert last["height"] >= 48, last
        shot(page, f"phone-agenda-month-{weeks}.png")
    page.get_by_role("button", name="Next", exact=True).click()
    expect(page.get_by_role("heading", name="September 2026")).to_be_visible()

    # A free hour becomes an appointment. It is there before the server has said anything back.
    view("Day")
    page.get_by_role("button", name="Today", exact=True).click()
    now_line = page.locator("[data-agenda-now]")
    expect(now_line).to_be_visible()
    assert now_line.bounding_box()["y"] < dock.bounding_box()["y"], "now is behind the bar"
    column = page.locator("[data-agenda-column]")
    assert_reachable(column)
    # The first one also makes the room it is kept in, which has to arrive with its encryption.
    first_meeting = f"Call home {stamp}"
    page.get_by_role("button", name="New appointment", exact=True).click()
    expect(page.get_by_role("dialog").get_by_role("textbox", name="Name")).to_be_focused()
    page.keyboard.type(first_meeting)
    page.keyboard.press("Enter")
    expect(page.locator("[data-agenda-event=appointment]")).to_contain_text(first_meeting,
                                                                           timeout=30000)
    expect(page.get_by_role("dialog")).to_have_count(0)
    page.evaluate("window.__slow = true")
    hour = column.bounding_box()["height"] / 24
    column.click(position={"x": 100, "y": 21 * hour + 5})
    sheet = page.get_by_role("dialog", name="New appointment")
    name = sheet.get_by_role("textbox", name="Name")
    expect(name).to_be_focused()
    set_keyboard(page, KEYBOARD)
    assert_over_keyboard(page, name, "the field")
    assert_over_keyboard(page, sheet.get_by_role("button", name="Create", exact=True), "Create")
    shot(page, "phone-agenda-keyboard.png")
    meeting = f"Dinner {stamp}"
    page.keyboard.type(meeting)
    set_keyboard(page, 0)
    expect(sheet.get_by_role("combobox", name="Starts")).to_have_value(str(21 * 60))
    # Back leaves the choice of a day, and not the form with what was typed.
    sheet.get_by_role("button", name=re.compile("^Day")).click()
    expect(page.get_by_role("dialog", name="Day", exact=True)).to_be_visible()
    page.go_back()
    expect(name).to_have_value(meeting)
    sheet.get_by_role("button", name="Create", exact=True).click()
    event = page.locator("[data-agenda-event=appointment]", has_text="Dinner")
    expect(event).to_contain_text(meeting, timeout=5000)
    page.wait_for_timeout(400)
    for name_of_view in ("Month", "List", "Week"):
        view(name_of_view)
        expect(event).to_have_count(1)
    page.get_by_role("navigation", name="Parts of My day").get_by_role(
        "link", name="Today", exact=True).click()
    line = page.locator("[data-day-item=appointment]", has_text=re.compile("dinner", re.I))
    expect(line).to_contain_text(meeting, timeout=5000)

    # Back, and Escape, leave a change for the details under it.
    details = page.get_by_role("dialog", name="Appointment", exact=True)
    page.get_by_role("button", name=f"More about {meeting}").click()
    for leave in (page.go_back, lambda: page.keyboard.press("Escape")):
        details.get_by_role("button", name="Edit appointment").click()
        expect(page.get_by_role("dialog", name="Edit appointment")).to_be_visible()
        page.wait_for_timeout(400)
        leave()
        expect(details).to_be_visible()
        page.wait_for_timeout(400)
    page.go_back()
    expect(page.get_by_role("dialog")).to_have_count(0)
    page.wait_for_timeout(400)

    # Changed and deleted, just as soon.
    page.get_by_role("button", name=f"More about {meeting}").click()
    page.get_by_role("button", name="Edit appointment").click()
    renamed = f"Late dinner {stamp}"
    page.get_by_role("textbox", name="Name").fill(renamed)
    page.get_by_role("button", name="Save", exact=True).click()
    expect(line).to_contain_text(renamed, timeout=5000)
    page.get_by_role("button", name=f"More about {renamed}").click(timeout=5000)
    page.get_by_role("button", name="Delete appointment").click()
    expect(line).to_have_count(0, timeout=5000)
    page.get_by_role("button", name="Undo", exact=True).click()
    expect(line).to_contain_text(renamed, timeout=5000)
    page.evaluate("window.__slow = false")
    poll_api(lambda: len(api(f"/user/{me}/account_data/com.rimpo.appointments",
                             token).get("items", [])) == 2, "the appointment is not kept")
    page.wait_for_timeout(1500)
    expect(line).to_have_count(1)

    # A day opened from the month goes back to it, and the month is still the chosen view.
    page.get_by_role("link", name="Agenda", exact=True).click()
    view("Month")
    page.get_by_role("button", name="See the day").click()
    expect(page.locator("[data-agenda=day]")).to_be_visible()
    page.go_back()
    expect(month).to_be_visible()
    page.reload()
    expect(month).to_be_visible(timeout=60000)

    # A week shows three days or so from today, and the hours stay beside the others.
    view("Week")
    columns = page.locator("[data-agenda-column]")
    expect(columns).to_have_count(7)
    assert columns.first.bounding_box()["width"] >= 96, "a day of the week can't be read"
    today = page.locator("[data-agenda-column='2026-12-23']").bounding_box()
    assert today["x"] >= 0 and today["x"] + today["width"] <= 360, today

    # A new task's field, and one low in a form that no longer fits.
    page.get_by_role("link", name="Tasks", exact=True).click()
    page.get_by_role("button", name="New task", exact=True).click()
    field = page.get_by_role("dialog", name="New task").get_by_role("combobox")
    set_keyboard(page, KEYBOARD)
    assert_over_keyboard(page, field, "the new task")
    set_keyboard(page, 0)
    page.go_back()
    expect(page.get_by_role("dialog")).to_have_count(0)

    # Large text on a small phone: the last week and the last hour can still be reached.
    page.evaluate("""() => {
        const settings = JSON.parse(localStorage.getItem('settings') || '{}');
        localStorage.setItem('settings', JSON.stringify({ ...settings, pageZoom: 125 }));
    }""")
    page.set_viewport_size({"width": 360, "height": 640})
    page.goto(f"{web}/day/agenda/?on=2026-08-01")
    expect(agenda_view).to_be_visible(timeout=60000)
    view("Month")
    assert_reachable(month.locator("[data-agenda-day]").last)
    for name_of_view in ("Day", "Week"):
        view(name_of_view)
        assert_reachable(page.locator("[data-agenda-column]").last)
    assert agenda_view.evaluate("view => view.scrollWidth <= view.clientWidth"), "cut at the side"
    page.context.close()
    clear()
    forget_notes(account)
    print("Phone agenda: nothing cut in any view, appointments at once on a slow server, and "
          "sheets over the keyboard.", flush=True)


# Every answer of sync and every write of account data arrives after `ms`; all fail while `off`.
SLOW_NETWORK = """(ms) => {
  const real = window.fetch;
  window.testNetwork = { ms, off: false };
  const wait = () => new Promise((done) => setTimeout(done, window.testNetwork.ms));
  window.fetch = async (...args) => {
    if (window.testNetwork.off) throw new TypeError('Failed to fetch');
    const url = String(args[0].url || args[0]);
    if (/account_data/.test(url) && args[1]?.method === 'PUT') await wait();
    const answer = await real(...args);
    if (/\\/sync/.test(url)) await wait();
    return answer;
  };
}"""


def day_tasks(browser):
    """New tasks are listed as they are written, on a slow network and without one, and `#`
    lists the rooms to choose from. One session only: another one would hide what it misses."""
    user, password = users[1]
    account = api_login(user, password)
    token, me = account["access_token"], quote(account["user_id"], safe="")

    def stored():
        try:
            return api(f"/user/{me}/account_data/com.rimpo.my_tasks", token).get("items", [])
        except urllib.error.HTTPError:
            return []

    api(f"/user/{me}/account_data/com.rimpo.my_tasks", token, {}, "PUT")
    forget_notes(account)
    names = [f"Décor {stamp}", f"Print and paper {stamp}"]
    rooms = [api("/createRoom", token, {"name": name})["room_id"] for name in names]
    space = api("/createRoom", token, {"name": f"Studio {stamp}",
                                       "creation_content": {"type": "m.space"}})["room_id"]
    api(f"/rooms/{quote(space)}/state/m.space.child/{quote(rooms[0])}", token, {"via": ["x"]},
        "PUT")
    asked = f"Fold the leaflets {stamp}"
    api(f"/rooms/{quote(rooms[0])}/send/m.room.message/{uuid.uuid4().hex}", token,
        {"msgtype": "m.text", "body": asked}, "PUT")

    page = new_page(browser, {"width": 360, "height": 780}, touch=True)
    login(page, user, password)
    field = page.locator("[data-day=tasks]").get_by_role("combobox", name="Add a task")
    open_past_device_prompt(page, f"{web}/day/tasks/", field)

    def region(name):
        return page.get_by_role("region", name=name, exact=True)

    def row(text):
        return page.get_by_role("listitem").filter(has_text=text)

    # The first task ever, for which the Notes room is made first, and another right after it.
    page.wait_for_timeout(1500)
    page.evaluate(SLOW_NETWORK, 4000)
    first, second = f"First of all {stamp}", f"Right after {stamp}"
    field.tap()
    page.keyboard.type(f"{first} today")
    page.keyboard.press("Enter")
    expect(region("Today")).to_contain_text(first, timeout=1000)
    page.keyboard.type(second)
    page.keyboard.press("Enter")
    expect(region("No date")).to_contain_text(second, timeout=1000)
    expect(page.locator("[data-task=open]")).to_have_count(2, timeout=60000)
    expect(page.get_by_role("listitem")).to_have_count(2)

    # With the room there, it is a task at once, and what happens to it shows at once.
    third = f"Order paper {stamp}"
    page.keyboard.type(f"{third} today")
    page.keyboard.press("Enter")
    task = page.locator("[data-task=open]").filter(has_text=third)
    expect(task).to_be_visible(timeout=2500)
    task.get_by_role("checkbox").click()
    expect(region("Done today")).to_contain_text(third, timeout=1000)
    page.get_by_role("button", name="Undo").click(timeout=10000)
    expect(region("Today")).to_contain_text(third, timeout=1000)
    task.get_by_role("button").click()
    page.get_by_role("dialog", name="Task").get_by_role("button", name=re.compile("^Due date")).click()
    dates = page.get_by_role("dialog", name="Due date")
    wait_settled(dates)
    assert dates.get_by_role("radio").first.locator("span").first.bounding_box()["x"] >= 16
    # Back leaves one step at a time.
    dates.get_by_role("radio", name=re.compile("^Choose a date")).click()
    expect(dates.get_by_role("radio")).to_have_count(0)
    page.go_back()
    expect(dates.get_by_role("radio")).to_have_count(5)
    page.go_back()
    expect(page.get_by_role("dialog", name="Task", exact=True)).to_be_visible()
    page.get_by_role("dialog", name="Task").get_by_role("button", name=re.compile("^Due date")).click()
    dates.get_by_role("radio", name=re.compile("^Tomorrow")).click()
    page.keyboard.press("Escape")
    expect(region("Next 7 days")).to_contain_text(third, timeout=2000)

    # Without a network the words stay, with a way to send them, also on Today.
    page.evaluate("window.testNetwork.off = true")
    lost = f"Written offline {stamp}"
    field.fill(lost)
    page.keyboard.press("Enter")
    unsent = page.locator("[data-task=unsent]").filter(has_text=lost)
    expect(unsent).to_contain_text("Not sent", timeout=60000)
    shot(page, "day-tasks-unsent.png")
    parts = page.get_by_role("navigation", name="Parts of My day")
    parts.get_by_role("link", name="Today", exact=True).click()
    expect(unsent).to_be_visible()
    parts.get_by_role("link", name="Tasks", exact=True).click()
    page.evaluate("Object.assign(window.testNetwork, { off: false, ms: 0 })")
    assert_touch_target(page, unsent.get_by_role("button", name="Try again"))
    unsent.get_by_role("button", name="Try again").click()
    expect(page.locator("[data-task=open]").filter(has_text=lost)).to_have_count(1, timeout=30000)
    expect(unsent).to_have_count(0)

    # `#` lists the rooms over the keyboard; the field keeps the focus, and with it the keyboard.
    page.evaluate("document.documentElement.style.setProperty('--rimpo-inset-ime', '300px')")
    field.tap()
    page.keyboard.type("Pick colors #")
    options = page.get_by_role("listbox", name="Rooms").get_by_role("option")
    expect(options.filter(has_text=names[0])).to_be_visible()
    assert_touch_target(page, options.first)
    box = page.get_by_role("listbox").bounding_box()
    assert box["y"] + box["height"] <= 780 - 300, box
    page.keyboard.type("deco")
    expect(options).to_have_count(1)
    expect(options.first).to_contain_text(f"Studio {stamp}")
    options.first.tap()
    expect(field).to_be_focused()
    expect(field).to_have_value("Pick colors ")
    page.keyboard.type("today")
    chip = page.get_by_role("button", name=f"Remove #{names[0]}")
    assert_touch_target(page, chip)
    shot(page, "day-tasks-room-chosen.png")
    page.keyboard.press("Enter")
    expect(row("Pick colors")).to_contain_text(f"#{names[0]}")
    expect(chip).to_have_count(0)

    # By the keyboard alone, and in the sheet, where Escape closes the list first.
    page.get_by_role("button", name="New task").click()
    sheet = page.get_by_role("dialog", name="New task")
    line = sheet.get_by_role("combobox")
    expect(line).to_be_focused()
    wait_settled(sheet)
    page.keyboard.type("Cut cards #")
    expect(options.first).to_be_visible()
    page.keyboard.press("Escape")
    expect(options).to_have_count(0)
    expect(sheet).to_be_visible()
    page.keyboard.press("Backspace")
    page.keyboard.type("#paper")
    expect(options).to_have_count(1)
    page.keyboard.press("Enter")
    expect(line).to_have_value("Cut cards ")
    page.keyboard.press("Enter")
    expect(sheet).to_have_count(0)
    expect(row("Cut cards")).to_contain_text(f"#{names[1]}")
    page.evaluate("document.documentElement.style.removeProperty('--rimpo-inset-ime')")

    # The account's list holds them all, so they are here after a restart.
    poll_api(lambda: len(stored()) == 6, "the account does not list the tasks")
    page.reload()
    expect(page.locator("[data-task=open]")).to_have_count(6, timeout=60000)

    # One made from a message is listed by the time My day opens.
    page.goto(f"{web}/home/{quote(rooms[0], safe='')}/")
    message = page.get_by_text(asked, exact=True).last
    expect(message).to_be_visible(timeout=30000)
    page.wait_for_timeout(800)
    page.evaluate(SLOW_NETWORK, 6000)
    long_press(page, message)
    page.get_by_role("button", name="Create task", exact=True).click()
    form = page.get_by_role("dialog", name="Create task")
    wait_settled(form)
    form.get_by_role("button", name="Create task", exact=True).click()
    expect(form).to_have_count(0)
    page.go_back()
    page.get_by_role("navigation", name="Primary").get_by_role(
        "link", name="My day", exact=True).click()
    parts.get_by_role("link", name="Tasks", exact=True).click()
    expect(row(asked)).to_be_visible(timeout=2000)

    page.context.close()
    api(f"/user/{me}/account_data/com.rimpo.my_tasks", token, {}, "PUT")
    forget_notes(account)
    for room_id in (*rooms, space):
        leave_and_forget(account, room_id)
    print("Tasks in My day: listed as they are written, on a slow network and without one, and "
          "rooms chosen after #.", flush=True)


def agenda(browser):
    """The person's own calendars: connecting one with the code of the browser's page, the next
    days, a question that goes only after its events were shown, and disconnecting. The Gateway
    is simulated."""
    user, password = users[0]
    config = {"agentManager": {"homeserverUrl": hs, "gatewayUrl": "https://gateway.invalid"}}
    account = api_login(user, password)
    # Only what the calendars bring is counted.
    for kind in ("my_tasks", "task_slots", "appointments", "reminders"):
        api(f"/user/{quote(account['user_id'], safe='')}/account_data/com.rimpo.{kind}",
            account["access_token"], {}, "PUT")
    room_id = api("/createRoom", account["access_token"], {"name": f"agenda-{stamp}"})["room_id"]
    agent = "@planner:" + account["user_id"].split(":", 1)[1]
    question = "Am I free tomorrow?"

    for viewport, scheme in ((PHONE, "light"), (DESKTOP, "dark")):
        phone = viewport is PHONE
        size = "phone" if phone else "desktop"
        gateway = FakeCalendars(room_id, agent)
        page = new_page(browser, viewport, client_config=config, color_scheme=scheme, touch=phone)
        page.context.route("**/rimpo-gateway/**", gateway)
        login(page, user, password)

        def leave():
            page.keyboard.press("Escape")
            expect(page.get_by_role("dialog")).to_have_count(0)
            page.wait_for_timeout(300)  # a sheet also goes back in the history

        entry = page.get_by_role("navigation", name="Parts of My day").get_by_role(
            "link", name="Agenda", exact=True)
        open_past_device_prompt(page, f"{web}/day/", entry)
        entry.click()
        expect(page.get_by_role("heading", name="See your next days here")).to_be_visible(
            timeout=30000)
        shot(page, f"agenda-start-{size}.png")

        # The sign-in opens in the browser; its page ends with a code.
        page.get_by_role("button", name="Connect a calendar").click()
        dialog = page.get_by_role("dialog")
        dialog.get_by_role("button", name=re.compile("Google Calendar")).click()
        expect(dialog.get_by_text("can’t change anything", exact=False)).to_be_visible()
        link = dialog.get_by_role("link", name="Continue to Google")
        expect(link).to_have_attribute("href", gateway.SIGN_IN)
        shot(page, f"agenda-connect-{size}.png")
        with page.context.expect_page() as opened:
            link.click()
        opened.value.close()
        code = dialog.get_by_role("textbox", name="Code")
        connect = dialog.get_by_role("button", name="Connect Google Calendar")
        expect(connect).to_be_disabled()
        code.fill("WRONG234")
        connect.click()
        expect(dialog.get_by_role("alert")).to_contain_text("wrong or has expired")
        code.fill("abcd-2345")
        shot(page, f"agenda-code-{size}.png")
        connect.click()
        expect(dialog.get_by_role("button", name=re.compile("Google Calendar"))).to_contain_text(
            "Connected")
        leave()

        rows = page.locator("[data-agenda-event]")
        expect(rows).to_have_count(3)
        expect(rows.first).to_contain_text("Now")
        # With one calendar its name says nothing.
        expect(rows.first).not_to_contain_text("Google")
        gateway.connected.add("outlook")
        page.reload()
        expect(rows).to_have_count(5, timeout=60000)
        expect(rows.filter(has_text="Call with the client")).to_contain_text("Not confirmed")
        expect(rows.filter(has_text="Company holiday")).to_contain_text("All day")
        for name in ("Today", "Tomorrow"):
            expect(page.get_by_role("heading", name=name, exact=True)).to_be_visible()
        assert page.locator("[data-agenda]").evaluate(
            "list => list.scrollWidth <= list.clientWidth"), "a line is cut"
        shot(page, f"agenda-{size}.png")

        # The same days as a calendar: hours of a day or a week, and a month.
        def view(name):
            page.get_by_role("radio", name=name, exact=True).click()

        view("Week")
        hours = page.locator("[data-agenda-hours]")
        expect(hours.locator("[data-agenda-column]")).to_have_count(7)
        expect(hours.locator("[data-agenda-now]")).to_be_visible()
        page.wait_for_timeout(500)
        assert page.locator("[data-agenda]").evaluate(
            "view => view.scrollWidth <= view.clientWidth && "
            "view.parentElement.scrollHeight <= view.parentElement.clientHeight + 1 || "
            "getComputedStyle(view.parentElement).paddingBottom"), "the week is cut"
        shot(page, f"agenda-week-{size}.png")
        hours.get_by_role("button", name=re.compile("^Sprint planning")).first.click()
        expect(dialog).to_contain_text("Room 2")
        page.wait_for_timeout(400)
        shot(page, f"agenda-event-{size}.png")
        leave()
        view("Day")
        expect(hours.locator("[data-agenda-column]")).to_have_count(1)
        page.wait_for_timeout(300)
        shot(page, f"agenda-day-{size}.png")
        if phone:  # the days of the week are over the hours
            page.goto(f"{web}/day/agenda/?on={datetime.now() + timedelta(days=1):%Y-%m-%d}")
        else:
            page.get_by_role("button", name="Next", exact=True).click()
        expect(hours.get_by_role("button", name=re.compile("^Design review"))).to_be_visible()
        view("Month")
        tomorrow = datetime.now() + timedelta(days=1)
        month = page.locator("[data-agenda-month]")
        cell = month.locator(f"[data-agenda-day='{tomorrow:%Y-%m-%d}']")
        expect(cell).to_have_accessible_name(re.compile("2 events$"))
        page.wait_for_timeout(300)
        shot(page, f"agenda-month-{size}.png")
        cell.click()
        if phone:  # what the day has is under the month, with a way to its hours
            chosen = page.locator("[data-agenda-chosen]")
            expect(chosen.locator("[data-agenda-event]")).to_have_count(2)
            chosen.get_by_role("button", name="See the day").click()
        expect(hours.get_by_role("button", name=re.compile("^Call with the client"))).to_be_visible()
        # The view is remembered.
        page.reload()
        expect(page.get_by_role("radio", name="Day", exact=True)).to_be_checked(timeout=60000)
        view("List")

        # A question: first what would go, then the answer.
        page.get_by_role("button", name="Ask about your agenda").click()
        dialog.get_by_role("textbox", name="Your question").fill(question)
        shot(page, f"agenda-question-{size}.png")
        dialog.get_by_role("button", name="Continue").click()
        expect(dialog.get_by_text("5 events")).to_be_visible()
        expect(dialog.get_by_role("list", name="What is sent")).to_contain_text(
            "Team lunch (Bistro Azul)")
        assert not any(path.endswith("/send") for _, path, _ in gateway.requests)
        page.wait_for_timeout(400)
        shot(page, f"agenda-confirm-{size}.png")
        send = dialog.get_by_role("button", name="Send to Anthropic")
        gateway.refuse_send = (409, "not what was confirmed")
        send.click()
        expect(dialog.get_by_role("alert")).to_contain_text("nothing was sent")
        # What was typed is still there.
        expect(dialog.get_by_role("textbox", name="Your question")).to_have_value(question)
        gateway.refuse_send = None
        dialog.get_by_role("button", name="Continue").click()
        send.click()
        answer = dialog.locator("[data-agenda-answer]")
        expect(answer).to_contain_text("After it, the day is free.")
        expect(answer).to_contain_text("Design review")
        expect(dialog.get_by_text("Only you see this.", exact=False)).to_be_visible()
        page.wait_for_timeout(400)
        shot(page, f"agenda-answer-{size}.png")
        leave()

        # What is missing is said, and what is there stays.
        gateway.expired = {"outlook"}
        page.reload()
        expect(page.get_by_text("Outlook needs you to sign in again", exact=False)).to_be_visible(
            timeout=60000)
        expect(rows).to_have_count(3)
        gateway.expired, gateway.unavailable = set(), ["google"]
        page.reload()
        expect(page.get_by_text("Google Calendar didn’t answer", exact=False)).to_be_visible(
            timeout=60000)
        shot(page, f"agenda-missing-{size}.png")

        page.get_by_role("button", name="Calendars", exact=True).click()
        dialog.get_by_role("button", name=re.compile("Google Calendar")).click()
        page.wait_for_timeout(400)
        shot(page, f"agenda-disconnect-{size}.png")
        dialog.get_by_role("button", name="Disconnect", exact=True).click()
        expect(dialog.get_by_role("button", name=re.compile("Google Calendar"))).to_contain_text(
            "Not connected")
        assert ("DELETE", "/calendars/google", None) in gateway.requests
        page.context.close()

    # Nothing of it in the room, and no entry where the Gateway has no calendars.
    messages = api(f"/rooms/{quote(room_id)}/messages?dir=b&limit=50", account["access_token"])
    assert not [e for e in messages["chunk"] if e["type"] == "m.room.message"], messages
    page = new_page(browser, PHONE, client_config=config)
    page.context.route("**/rimpo-gateway/**", lambda route: route.fulfill(
        json={"version": 1, "events": [], "more": False, "unavailable": [], "calendars": []}
        if "/calendars/events" in route.request.url else []))
    login(page, user, password)
    open_past_device_prompt(page, f"{web}/day/agenda/", page.locator("[data-agenda]"))
    page.wait_for_timeout(1000)
    expect(page.get_by_role("button", name="Connect a calendar")).to_have_count(0)
    page.context.close()
    print("Agenda: a calendar connected by code, the next days, a confirmed question and "
          "disconnecting, on a phone and the desktop.", flush=True)


def phone_addresses_on_desktop(browser):
    """What only phones have a screen for opens in the desktop's own place, also when a window is
    made wider; a word that is no address says so instead of offering to join it."""
    user, password = users[0]
    account = api_login(user, password)
    room_id = api("/createRoom", account["access_token"], {"name": f"wide-{stamp}"})["room_id"]
    room = quote(room_id, safe="")

    page = new_page(browser, DESKTOP)
    login(page, user, password)
    # Made wider while the settings are open.
    page.set_viewport_size(PHONE)
    open_past_device_prompt(page, f"{web}/settings/notifications/",
                            page.locator("[data-phone-settings]"))
    page.set_viewport_size(DESKTOP)
    page.wait_for_url("**/home/", timeout=30_000)
    expect(page.get_by_text("Keywords", exact=True).first).to_be_visible()
    shot(page, "address-settings-desktop.png")
    page.keyboard.press("Escape")
    page.reload()
    expect(page.get_by_role("heading", level=1)).to_be_visible(timeout=30_000)
    expect(page.get_by_text("Keywords", exact=True)).to_have_count(0)

    for path, end in (
        (f"/home/{room}/info/", f"/home/{room}/"),
        (f"/home/{room}/settings/", f"/home/{room}/"),
        (f"/home/{room}/settings/roles/", f"/home/{room}/"),
        ("/agents-manage/new/", "/agents/"),
    ):
        page.goto(web + path)
        page.wait_for_url(lambda url, end=end: unquote(url).endswith(unquote(end)), timeout=30_000)

    for size, viewport in (("desktop", DESKTOP), ("phone", PHONE)):
        page.set_viewport_size(viewport)
        page.goto(f"{web}/nothing-here/")
        expect(page.get_by_role("heading", name="Page not found")).to_be_visible(timeout=30_000)
        expect(page.get_by_role("button", name="Join", exact=True)).to_have_count(0)
        page.wait_for_timeout(400)
        shot(page, f"address-unknown-{size}.png")
        page.get_by_role("button", name="Go to Rooms").click()
        page.wait_for_url("**/home/")
    page.context.close()
    print("Addresses: phone screens lead to the desktop's own, and an unknown one says so.",
          flush=True)


def incoming_call(browser):
    """A call that comes in: it rings on the phone, stops by itself, tells the caller of a decline,
    is left to the Android app while that is out of sight, and shows a notification on a desktop
    whose window is behind others. phone_call_smoke.py makes real calls."""
    (user, password), (other, other_password) = users[:2]
    alice, bob = api_login(user, password), api_login(other, other_password)
    room_id = api("/createRoom", alice["access_token"], {
        "preset": "trusted_private_chat", "is_direct": True, "invite": [bob["user_id"]],
        "power_level_content_override": {"events": {"org.matrix.msc3401.call.member": 0}},
    })["room_id"]
    room = quote(room_id, safe="")
    api(f"/join/{room}", bob["access_token"], {})
    path = f"/user/{quote(alice['user_id'], safe='')}/account_data/m.direct"
    api(path, alice["access_token"], {bob["user_id"]: [room_id]}, method="PUT")
    member_key = quote(f"_{bob['user_id']}_{bob['device_id']}_m.call", safe="")
    member = f"/rooms/{room}/state/org.matrix.msc3401.call.member/{member_key}"

    def ring(lifetime=30_000, intent="video"):
        joined = api(member, bob["access_token"], {
            "application": "m.call", "call_id": "", "scope": "m.room", "device_id": bob["device_id"],
            "expires": 14_400_000, "m.call.intent": intent,
            "focus_active": {"type": "livekit", "focus_selection": "oldest_membership"},
            "foci_preferred": [{"type": "livekit", "livekit_alias": room_id,
                                "livekit_service_url": "https://calls.example.org"}],
        }, method="PUT")["event_id"]
        return api(f"/rooms/{room}/send/org.matrix.msc4075.rtc.notification/{uuid.uuid4().hex}",
                   bob["access_token"], {
                       "notification_type": "ring", "sender_ts": int(time.time() * 1000),
                       "lifetime": lifetime, "m.call.intent": intent,
                       "m.mentions": {"room": True, "user_ids": []},
                       "m.relates_to": {"rel_type": "m.reference", "event_id": joined},
                   }, method="PUT")["event_id"]

    def declined(event):
        chunk = api(f"/rooms/{room}/messages?dir=b&limit=10", bob["access_token"])["chunk"]
        return any(e["type"] == "org.matrix.msc4310.rtc.decline"
                   and e["content"]["m.relates_to"]["event_id"] == event for e in chunk)

    def calls_announced(page):
        info = json.dumps({"m.homeserver": {"base_url": hs}, "org.matrix.msc4143.rtc_foci": [
            {"type": "livekit", "livekit_service_url": "https://calls.example.org"}]})
        page.context.route("**/.well-known/matrix/client", lambda route: route.fulfill(
            body=info, content_type="application/json",
            headers={"Access-Control-Allow-Origin": "*"}))

    page = new_page(browser, PHONE, touch=True, service_workers="block")
    page.add_init_script(FAKE_ANDROID_ACTIONS + FAKE_ANDROID_BACKGROUND)
    calls_announced(page)
    login(page, user, password)
    question = page.get_by_role("dialog", name="Receive messages on time?")
    expect(question).to_be_visible(timeout=60000)
    question.get_by_role("button", name="Not now", exact=True).click()
    expect(question).to_have_count(0)
    incoming = page.locator("[data-incoming-call]")

    # Declined: the caller has to hear of the very event that rang.
    event = ring()
    expect(incoming).to_contain_text("Incoming video call", timeout=30000)
    shot(page, "call-incoming-phone.png")
    incoming.get_by_role("button", name="Decline", exact=True).click()
    expect(incoming).to_have_count(0)
    page.wait_for_function(
        "(event) => window.__posted.notifications.some((m) => m.type === 'callDone' && m.event === event)",
        arg=event)
    for _ in range(40):
        if declined(event):
            break
        page.wait_for_timeout(250)
    assert declined(event), "the caller was not told"

    # Nobody answers, and it runs out; the caller gives up.
    ring(lifetime=6_000)
    expect(incoming).to_be_visible(timeout=30000)
    expect(incoming).to_have_count(0, timeout=9000)
    ring()
    expect(incoming).to_be_visible(timeout=30000)
    api(member, bob["access_token"], {}, method="PUT")
    expect(incoming).to_have_count(0, timeout=15000)

    # Out of sight Android's side rings; it gives the page the call once the app is opened.
    page.evaluate("window.rimpoAppForeground = false; window.dispatchEvent(new Event('rimpo-app-pause'))")
    event = ring()
    page.wait_for_timeout(4000)
    expect(incoming).to_have_count(0)
    hand_over = """([room, event, sender, answer]) => {
        window.rimpoAppForeground = true;
        window.dispatchEvent(new Event('rimpo-app-resume'));
        window.rimpoOpenCall = { room, event, sender, answer, video: true, until: Date.now() + 20000 };
        window.dispatchEvent(new Event('rimpo-open-call'));
    }"""
    page.evaluate(hand_over, [room_id, event, bob["user_id"], False])
    expect(incoming).to_contain_text("Incoming video call")
    incoming.get_by_role("button", name="Decline", exact=True).click()
    expect(incoming).to_have_count(0)
    # Accepted there already: the call opens without asking again.
    event = ring()
    expect(incoming).to_be_visible(timeout=30000)
    page.evaluate("window.dispatchEvent(new Event('rimpo-app-pause'))")
    expect(incoming).to_have_count(0)
    page.evaluate(hand_over, [room_id, event, bob["user_id"], True])
    expect(page.locator("[data-call-status]")).to_be_visible(timeout=30000)
    expect(incoming).to_have_count(0)
    page.context.close()

    # On a desktop, with the window behind others.
    page = new_page(browser, DESKTOP, service_workers="block")
    page.add_init_script("""
        window.__notices = [];
        window.Notification = class {
            static permission = 'granted';
            constructor(title, options) { this.title = title; this.body = options?.body;
                window.__notices.push(this); }
            close() { this.closed = true; }
        };""")
    calls_announced(page)
    login(page, user, password)
    # What is there at the first sync is no news.
    expect(page.get_by_role("heading", name="Getting started")).to_be_visible(timeout=60000)
    page.wait_for_timeout(2000)
    page.evaluate("document.hasFocus = () => false")
    event = ring(intent="audio")
    expect(page.get_by_role("button", name="Accept", exact=True)).to_be_visible(timeout=30000)
    notice = """() => window.__notices.filter((n) => n.body === 'Incoming voice call')
        .map((n) => [n.title, !!n.closed])"""
    assert [closed for _, closed in page.evaluate(notice)] == [False], page.evaluate(notice)
    page.wait_for_timeout(600)
    shot(page, "call-incoming-desktop.png")
    page.get_by_role("button", name="Decline", exact=True).click()
    page.wait_for_function(
        "() => window.__notices.every((n) => n.body !== 'Incoming voice call' || n.closed)")
    for _ in range(40):
        if declined(event):
            break
        page.wait_for_timeout(250)
    assert declined(event), "the caller was not told"
    api(member, bob["access_token"], {}, method="PUT")
    page.context.close()
    print("Incoming calls: ring, run out, decline heard by the caller, handed over from Android, "
          "and a desktop notification.", flush=True)


def enter_new_line(browser):
    """Enter on an Android keyboard starts a new line, in a new message and in one being edited;
    on a desktop it still sends."""
    user, password = users[0]
    token = api_login(user, password)["access_token"]
    room_id = api("/createRoom", token, {"name": f"enter-{stamp}"})["room_id"]
    room = quote(room_id, safe="")

    def bodies():
        chunk = api(f"/rooms/{room}/messages?dir=b&limit=20", token)["chunk"]
        return [(e["content"].get("m.new_content") or e["content"])["body"]
                for e in chunk if e["type"] == "m.room.message" and "body" in e["content"]]

    def until_sent(body):
        for _ in range(60):
            if bodies()[:1] == [body]:
                return
            page.wait_for_timeout(250)
        raise AssertionError(f"{bodies()} does not start with {body!r}")

    page = new_page(browser, PHONE, touch=True)
    page.add_init_script("""Object.defineProperty(navigator, 'userAgent', { get: () =>
        'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36' })""")
    login(page, user, password)
    composer = page.locator("[data-phone-composer]")
    field = composer.locator("[contenteditable=true]")
    open_past_device_prompt(page, f"{web}/home/{room}/", field)
    field.click()
    page.keyboard.type("first line")
    page.keyboard.press("Enter")
    page.keyboard.type("second line")
    page.wait_for_timeout(1500)
    assert bodies() == [], "Enter sent the message"
    shot(page, "composer-new-line.png")
    composer.get_by_role("button", name="Send", exact=True).click()
    until_sent("first line\nsecond line")
    expect(field).not_to_contain_text("second line")

    message = page.locator("[data-message-id]", has_text="second line")
    long_press(page, message)
    page.get_by_role("button", name="Edit", exact=True).click()
    editor = message.locator("[contenteditable=true]")
    expect(editor).to_be_visible()
    editor.click()
    page.keyboard.press("Control+End")
    page.keyboard.press("Enter")
    page.keyboard.type("third line")
    page.wait_for_timeout(1000)
    assert bodies() == ["first line\nsecond line"], "Enter saved the edit"
    shot(page, "edit-new-line.png")
    message.get_by_role("button", name="Save", exact=True).click()
    for _ in range(60):
        if any(b.endswith("second line\nthird line") for b in bodies()):
            break
        page.wait_for_timeout(250)
    assert any(b.endswith("second line\nthird line") for b in bodies()), bodies()
    page.context.close()

    page = new_page(browser, DESKTOP)
    login(page, user, password)
    page.goto(f"{web}/home/{room}/")
    field = page.locator("[contenteditable=true]").first
    expect(field).to_be_visible(timeout=30000)
    field.click()
    page.keyboard.type("from the desktop")
    page.keyboard.press("Enter")
    until_sent("from the desktop")
    page.context.close()
    print("Enter: a new line on Android, while editing too, and still sends on a desktop.", flush=True)


def composer_markdown(browser):
    """Markdown takes its style while it is typed and is sent the same way. An Android keyboard
    loses no letter, lists go on with Enter, and selected text has buttons on phones."""
    user, password = users[0]
    token = api_login(user, password)["access_token"]
    room_id = api("/createRoom", token, {"name": f"markdown-{stamp}"})["room_id"]
    room = quote(room_id, safe="")

    def last_content():
        chunk = api(f"/rooms/{room}/messages?dir=b&limit=5", token)["chunk"]
        messages = [e["content"] for e in chunk if e["type"] == "m.room.message"]
        return (messages[0].get("m.new_content") or messages[0]) if messages else {}

    def until(check, what):
        for _ in range(60):
            if check():
                return
            page.wait_for_timeout(250)
        raise AssertionError(what)

    # Every piece of text with what makes it look different.
    pieces_js = """(field) => [...field.querySelectorAll('[data-slate-leaf]')].map((leaf) => {
      const style = getComputedStyle(leaf);
      return [leaf.textContent, Number(style.fontWeight) >= 600 && 'bold',
        style.fontStyle === 'italic' && 'italic', Number(style.opacity) < 1 && 'dimmed']
        .filter(Boolean).join('|');
    })"""

    def has_pieces(field, expected):
        until(lambda: field.evaluate(pieces_js) == expected,
              f"{field.evaluate(pieces_js)} is not {expected}")

    page = new_page(browser, PHONE, touch=True)
    # `__busy` puts React's own scheduling off, as on a phone with a lot to do.
    page.add_init_script("""Object.defineProperty(navigator, 'userAgent', { get: () =>
        'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36' });
      const post = MessagePort.prototype.postMessage;
      MessagePort.prototype.postMessage = function busyPost(...args) {
        if (window.__busy) setTimeout(() => post.apply(this, args), window.__busy);
        else post.apply(this, args);
      };""")
    login(page, user, password)
    composer = page.locator("[data-phone-composer]")
    field = composer.locator("[contenteditable=true]")
    open_past_device_prompt(page, f"{web}/home/{room}/", field)
    keyboard = page.context.new_cdp_session(page)

    def write(word):
        """A word as Gboard writes it: composed letter by letter, then finished."""
        for end in range(1, len(word) + 1):
            keyboard.send("Input.imeSetComposition", {
                "text": word[:end], "selectionStart": end, "selectionEnd": end})
            page.wait_for_timeout(30)
        keyboard.send("Input.insertText", {"text": word})
        page.wait_for_timeout(30)

    def press(symbols):
        for symbol in symbols:
            keyboard.send("Input.insertText", {"text": symbol})
            page.wait_for_timeout(30)

    page.evaluate("window.__busy = 120")
    field.click()
    page.keyboard.type("first *line*", delay=60)
    has_pieces(field, ["first ", "*|dimmed", "line|italic", "*|dimmed"])
    page.evaluate("window.__busy = 0")

    page.keyboard.press("Enter")
    press("**")
    page.wait_for_timeout(100)
    press("x")
    page.keyboard.press("Backspace")
    write("bold")
    press("** ")
    write("snake")
    press("_")
    write("case")
    press("_")
    write("name")
    has_pieces(field, ["first ", "*|dimmed", "line|italic", "*|dimmed",
                       "**|dimmed", "bold|bold", "**|dimmed", " snake_case_name"])
    # The keyboard corrects a word it finished before.
    keyboard.send("Input.imeSetComposition", {
        "text": "bolder", "selectionStart": 6, "selectionEnd": 6,
        "replacementStart": 16, "replacementEnd": 20})
    keyboard.send("Input.insertText", {"text": "bolder"})
    has_pieces(field, ["first ", "*|dimmed", "line|italic", "*|dimmed",
                       "**|dimmed", "bolder|bold", "**|dimmed", " snake_case_name"])
    lines = field.locator("[data-slate-node=element]").evaluate_all(
        "(all) => all.map((line) => line.getBoundingClientRect().height)")
    assert len(set(lines)) == 1, f"styles change the height of a line: {lines}"

    page.keyboard.press("Control+End")
    page.keyboard.press("Enter")
    page.keyboard.type("- one", delay=20)
    page.keyboard.press("Enter")
    page.keyboard.type("two", delay=20)
    page.keyboard.press("Enter")
    page.keyboard.press("Enter")
    page.keyboard.type("end", delay=20)
    shots_light_and_dark(page, "composer-markdown")
    composer.get_by_role("button", name="Send", exact=True).click()
    until(lambda: last_content().get("body", "").endswith("end"), "nothing was sent")
    assert last_content()["body"] == (
        "first *line*\n**bolder** snake_case_name\n- one\n- two\nend"), last_content()
    assert last_content()["formatted_body"] == (
        'first <i data-md="*">line</i><br/><strong data-md="**">bolder</strong> snake_case_name'
        '<br/><ul data-md="-"><li><p>one</p></li><li><p>two</p></li></ul>end'), last_content()

    # Editing shows the same.
    message = page.locator("[data-message-id]", has_text="bolder")
    long_press(page, message)
    page.get_by_role("button", name="Edit", exact=True).click()
    editor = message.locator("[contenteditable=true]")
    expect(editor).to_contain_text("- two")
    pieces = editor.evaluate(pieces_js)
    assert "bolder|bold" in pieces and " snake_case_name" in pieces, pieces
    message.get_by_role("button", name="Cancel", exact=True).click()

    # Selected text has buttons, which write its Markdown.
    toolbar = composer.get_by_role("toolbar", name="Formatting")
    field.click()
    page.keyboard.type("so good", delay=60)
    page.wait_for_timeout(300)
    expect(toolbar).to_have_count(0)
    for _ in range(4):
        page.keyboard.press("Shift+ArrowLeft")
        page.wait_for_timeout(120)
    bold = toolbar.get_by_role("button", name="Bold", exact=True)
    expect(bold).to_have_attribute("aria-pressed", "false")
    size = bold.bounding_box()
    assert size["width"] >= 48 and size["height"] >= 48, size
    bold.click()
    expect(bold).to_have_attribute("aria-pressed", "true")
    expect(field).to_be_focused()
    has_pieces(field, ["so ", "**|dimmed", "good|bold", "**|dimmed"])
    shots_light_and_dark(page, "composer-selection")
    page.keyboard.press("Control+End")
    expect(toolbar).to_have_count(0)
    page.wait_for_timeout(300)
    press(" ")
    write("now")
    page.wait_for_timeout(300)
    composer.get_by_role("button", name="Send", exact=True).click()
    until(lambda: last_content().get("body") == "so **good** now", f"sent {last_content()}")
    assert last_content()["formatted_body"] == (
        'so <strong data-md="**">good</strong> now'), last_content()

    # `#` lists the rooms, and the one chosen becomes a link.
    page.keyboard.type("see #markdown-", delay=60)
    page.get_by_role("button", name=f"markdown-{stamp}", exact=False).last.click()
    expect(field).to_contain_text(f"see #markdown-{stamp}")
    page.wait_for_timeout(300)
    composer.get_by_role("button", name="Send", exact=True).click()
    until(lambda: room_id in last_content().get("formatted_body", ""), f"sent {last_content()}")
    # The ID says nothing to who reads the text alone. Enter chooses the first one found.
    assert last_content()["body"].strip() == f"see #markdown-{stamp}", last_content()
    page.keyboard.type("or #markdown-", delay=60)
    page.wait_for_timeout(300)
    page.keyboard.press("Enter")
    expect(field).to_contain_text(f"or #markdown-{stamp}")
    page.wait_for_timeout(300)
    composer.get_by_role("button", name="Send", exact=True).click()
    until(lambda: last_content().get("body", "").strip() == f"or #markdown-{stamp}",
          f"sent {last_content()}")
    # With nothing found it does what it always does, and @ is the same.
    page.keyboard.type("ticket #zzz9", delay=60)
    page.wait_for_timeout(300)
    page.keyboard.press("Enter")
    page.keyboard.type(f"@{user[:3]}", delay=60)
    page.wait_for_timeout(300)
    page.keyboard.press("Enter")
    page.wait_for_timeout(300)
    composer.get_by_role("button", name="Send", exact=True).click()
    until(lambda: last_content().get("body", "").startswith("ticket #zzz9\n@"),
          f"sent {last_content()}")
    assert last_content().get("m.mentions", {}).get("user_ids") or "matrix.to" in last_content().get(
        "formatted_body", ""), last_content()

    # Without the setting nothing is styled, and nothing is sent as Markdown.
    page.evaluate("""localStorage.setItem('settings', JSON.stringify({
        ...JSON.parse(localStorage.getItem('settings') ?? '{}'), isMarkdown: false }))""")
    page.reload()
    expect(field).to_be_visible(timeout=60000)
    field.click()
    page.keyboard.type("- **raw**", delay=30)
    page.keyboard.press("Enter")
    page.keyboard.type("end", delay=30)
    has_pieces(field, ["- **raw**", "end"])
    composer.get_by_role("button", name="Send", exact=True).click()
    until(lambda: last_content().get("body") == "- **raw**\nend", f"sent {last_content()}")
    assert "formatted_body" not in last_content(), last_content()
    page.context.close()
    print("Markdown: styled while typing and sent the same, with an Android keyboard too.",
          flush=True)


SCENARIOS = [
    shell_tabs, conversations_and_switcher, sign_in_screen, verify_prompt, room_flow,
    thread_flow, visual_v2, agents_tab, agents_manage, agent_approvals, approval_in_room,
    unsaved_agent,
    agent_encryption, activity_tab, settings_flow,
    search_flow, explore_flow, native_screens, room_photos, roles_permissions, call_button,
    language_choice, app_feel, device_feedback, direct_and_people, back_navigation,
    system_bar_insets, agent_actions, agent_visual_answers, work_notice_cards, outside_events,
    agent_schedules,
    thread_wide_content, send_status,
    join_requests, expired_session, android_share_and_actions, android_background, closed_window, copy_message_text,
    csv_preview,
    agent_files, catch_up,
    issue_approval, server_tool_approval,
    personal_notes,
    note_writing,
    note_safety,
    reminders,
    polls,
    tasks,
    my_day,
    phone_agenda,
    day_tasks,
    agenda,
    status,
    scheduled_messages, message_templates,
    phone_addresses_on_desktop, incoming_call, enter_new_line, composer_markdown,
]

if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel=os.environ.get("MATRIX_TEST_BROWSER_CHANNEL"),
            executable_path=os.environ.get("MATRIX_TEST_CHROMIUM"))
        try:
            only = os.environ.get("PHONE_SMOKE_ONLY")  # a scenario name, to run just that one
            for scenario in SCENARIOS:
                if only and scenario.__name__ != only:
                    continue
                scenario(browser)
        finally:
            browser.close()
