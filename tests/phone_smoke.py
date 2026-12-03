"""Exercise the phone UI at 390 x 844 against a disposable Matrix homeserver.

Scenarios run in order, each in fresh browser contexts. Run after tests/matrix_smoke.py with the
same environment (see HACKING.md).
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


def new_page(browser, viewport, client_config=None):
    context = browser.new_context(viewport=viewport, color_scheme="light")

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
    page.locator("input[name=usernameInput]").fill(user, timeout=30000)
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
    for label in ("Conversations", "Agents", "Activity"):
        # A tab with unread rooms is named "<label>, <n> unread".
        expect(nav.get_by_role("link", name=re.compile("^" + label))).to_be_visible()
        expect(nav.get_by_text(label, exact=True)).to_be_visible()

    nav_color = css_hex(nav.evaluate("(el) => getComputedStyle(el).backgroundColor"))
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
    dark_color = css_hex(nav.evaluate("(el) => getComputedStyle(el).backgroundColor"))
    assert dark_color != nav_color
    assert last_bars(page) == {"type": "bars", "navColor": dark_color, "navLightIcons": True}
    page.emulate_media(color_scheme="light")

    home_index = history_index(page)
    nav.get_by_role("link", name=re.compile("^Agents")).click()
    page.wait_for_url("**/agents/")
    expect(page.get_by_role("heading", name="Agents", exact=True)).to_be_visible()
    assert history_index(page) == home_index + 1, "Conversations -> Agents pushes"
    nav.get_by_role("link", name=re.compile("^Activity")).click()
    page.wait_for_url("**/inbox/")
    assert history_index(page) == home_index + 1, "Agents -> Activity replaces"
    page.go_back()
    page.wait_for_url("**/home/")
    expect(nav).to_be_visible()

    nav.get_by_role("link", name=re.compile("^Activity")).click()
    page.wait_for_url("**/inbox/")
    nav.get_by_role("link", name=re.compile("^Conversations")).click()
    page.wait_for_url("**/home/")
    assert history_index(page) == home_index, "Conversations goes back to its own entry"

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
        expect(bar.get_by_role("heading", name=entry)).to_be_visible()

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
    expect(bar.get_by_role("heading", name="Other rooms")).to_be_visible(timeout=60000)
    expect(row(random_name)).to_be_visible(timeout=30000)

    # An unread message shows on the row and on the Conversations tab, and Mark as read clears it.
    api(
        f"/rooms/{quote(random_id, safe='')}/send/m.room.message/{stamp}-unread",
        bob["access_token"], {"msgtype": "m.text", "body": "Deploy is out"}, method="PUT",
    )
    random_row = row(random_name)
    expect(random_row).to_contain_text("Deploy is out", timeout=30000)
    expect(random_row.get_by_label("1 unread")).to_be_visible()
    nav = page.get_by_role("navigation", name="Primary")
    expect(nav.get_by_role("link", name=re.compile(r"^Conversations, \d+ unread$"))).to_be_visible()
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
    expect(bar.get_by_role("heading", name="Other rooms")).to_be_visible()

    expect(bar.get_by_role("link", name="Search", exact=True).or_(
        bar.get_by_role("button", name="Search", exact=True))).to_be_visible()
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
    expect(bar.get_by_role("heading", name="Other rooms")).to_be_visible()
    page.context.close()
    print("Conversations list, space switcher, room actions and new conversation verified.",
          flush=True)


def sign_in_screen(browser):
    custom = {"homeserverList": [], "allowCustomHomeservers": True}
    page = new_page(browser, PHONE, custom)
    page.goto(web + "/login/")
    expect(page.locator("body")).to_have_class(re.compile(r"\bphone-ui\b"), timeout=30000)
    server = page.get_by_role("textbox", name="Company server")
    expect(server).to_be_visible(timeout=30000)
    expect(page.get_by_role("link", name="Twitter")).to_have_count(0)
    expect(page.get_by_role("link", name="About")).to_have_count(0)
    expect(page.get_by_text("Your team's workspace")).to_be_visible()
    # The petrol brand panel covers the top of the screen, under the status bar.
    panel = page.get_by_test_id("phone-auth-panel")
    box = panel.bounding_box()
    assert 0.4 * PHONE["height"] <= box["height"] <= 0.5 * PHONE["height"], box
    assert css_hex(panel.evaluate("(el) => getComputedStyle(el).backgroundColor")) == "#182c38"
    expect(page.locator("input[name=usernameInput]")).to_have_count(0)
    shot(page, "signin.png")
    server.fill(hs)
    page.get_by_role("button", name="Continue", exact=True).click()
    expect(page.locator("input[name=usernameInput]")).to_be_visible(timeout=30000)
    expect(page.locator("input[name=passwordInput]")).to_be_visible()
    expect(page.get_by_role("button", name="Login", exact=True)).to_be_visible()
    expect(page.get_by_role("link", name="Twitter")).to_have_count(0)
    page.wait_for_function("window.__rimpoUiMessages.some((m) => m.type === 'bars')")
    shot(page, "signin-login.png")
    # Change opens the field without the login form; Cancel brings the previous server back.
    page.get_by_role("button", name="Change", exact=True).click()
    expect(page.get_by_role("textbox", name="Company server")).to_have_value(hs)
    expect(page.locator("input[name=usernameInput]")).to_have_count(0)
    expect(page.get_by_role("button", name="Login", exact=True)).to_have_count(0)
    page.get_by_role("button", name="Cancel", exact=True).click()
    expect(page.get_by_text("Company server: " + hs, exact=True)).to_be_visible()
    expect(page.locator("input[name=usernameInput]")).to_be_visible()
    # A server fixed by the configuration is shown as text, never as a field.
    locked = new_page(browser, PHONE)
    locked.goto(web + "/login/")
    expect(locked.get_by_text("Company server: " + hs, exact=True)).to_be_visible(timeout=30000)
    expect(locked.get_by_role("textbox", name="Company server")).to_have_count(0)
    expect(locked.get_by_role("button", name="Continue", exact=True)).to_have_count(0)
    expect(locked.get_by_role("button", name="Login", exact=True)).to_be_visible()
    page.context.close()
    locked.context.close()
    print("Phone sign-in screen", flush=True)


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


SCENARIOS = [shell_tabs, conversations_and_switcher, sign_in_screen, verify_prompt]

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
