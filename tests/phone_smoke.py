"""Exercise the phone UI at 390 x 844 against a disposable Matrix homeserver.

Scenarios run in order, each in fresh browser contexts. Run after tests/matrix_smoke.py with the
same environment (see HACKING.md).
"""

import os
import re
from playwright.sync_api import expect, sync_playwright

hs = os.environ["MATRIX_TEST_HOMESERVER"].rstrip("/")
web = os.environ.get("MATRIX_TEST_CLIENT", "http://127.0.0.1:3000").rstrip("/")
users = [
    (os.environ["MATRIX_TEST_USER_1"], os.environ["MATRIX_TEST_PASSWORD_1"]),
    (os.environ["MATRIX_TEST_USER_2"], os.environ["MATRIX_TEST_PASSWORD_2"]),
]
PHONE = {"width": 390, "height": 844}
DESKTOP = {"width": 1280, "height": 800}

# Stands in for the Android activity's bridge so the bars messages the UI sends can be checked.
FAKE_ANDROID_BRIDGE = """
window.__rimpoUiMessages = [];
window.rimpoAndroidUi = { postMessage: (message) => window.__rimpoUiMessages.push(JSON.parse(message)) };
"""


def new_page(browser, viewport):
    context = browser.new_context(viewport=viewport, color_scheme="light")

    def configure(route):
        original = route.fetch()
        route.fulfill(response=original, json={
            **original.json(), "homeserverList": [hs],
            "allowCustomHomeservers": False, "allowRegistration": False,
        })

    context.route(web + "/config.json", configure)
    context.add_init_script(FAKE_ANDROID_BRIDGE)
    page = context.new_page()
    page.on("pageerror", lambda error: print("page error:", error, flush=True))
    return page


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


def shell_tabs(browser):
    user, password = users[0]
    page = new_page(browser, PHONE)
    login(page, user, password)
    expect(page.locator("body")).to_have_class(re.compile(r"\bphone-ui\b"))
    nav = page.get_by_role("navigation", name="Primary")
    for label in ("Conversations", "Agents", "Activity"):
        expect(nav.get_by_role("link", name=label, exact=True)).to_be_visible()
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
    nav.get_by_role("link", name="Agents", exact=True).click()
    page.wait_for_url("**/agents/")
    expect(page.get_by_role("heading", name="Agents", exact=True)).to_be_visible()
    assert history_index(page) == home_index + 1, "Conversations -> Agents pushes"
    nav.get_by_role("link", name="Activity", exact=True).click()
    page.wait_for_url("**/inbox/")
    assert history_index(page) == home_index + 1, "Agents -> Activity replaces"
    page.go_back()
    page.wait_for_url("**/home/")
    expect(nav).to_be_visible()

    nav.get_by_role("link", name="Activity", exact=True).click()
    page.wait_for_url("**/inbox/")
    nav.get_by_role("link", name="Conversations", exact=True).click()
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


SCENARIOS = [shell_tabs]

with sync_playwright() as p:
    browser = p.chromium.launch(channel=os.environ.get("MATRIX_TEST_BROWSER_CHANNEL"))
    try:
        for scenario in SCENARIOS:
            scenario(browser)
    finally:
        browser.close()
