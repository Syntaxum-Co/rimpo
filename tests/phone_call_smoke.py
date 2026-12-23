"""Two phones in one call, against a homeserver that advertises a LiveKit focus.

Needs the call stack described in HACKING.md ("Calls"): a Synapse whose server name is reachable
over HTTPS for the OpenID check, LiveKit, and lk-jwt-service. Chromium uses fake camera and
microphone devices. Set SSL_CERT_FILE to the homeserver's certificate when it is self-signed.

    MATRIX_TEST_HOMESERVER=https://localhost:8448 MATRIX_TEST_USER_1=... python tests/phone_call_smoke.py
"""

import os
import re
import sys
import time
import uuid
from urllib.parse import quote

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
import phone_smoke as smoke  # noqa: E402  (reads the same environment)

PHONE = smoke.PHONE
stamp = uuid.uuid4().hex[:6]
shots = os.environ.get("PHONE_SMOKE_SHOTS")


def shot(page, name):
    if shots:
        os.makedirs(shots, exist_ok=True)
        page.screenshot(path=os.path.join(shots, f"call-{name}.png"))


def phone(browser, color_scheme="light"):
    # Self-signed test servers: the page fetches the homeserver over HTTPS.
    context = browser.new_context(viewport=PHONE, color_scheme=color_scheme,
                                  ignore_https_errors=True, locale="en-US",
                                  permissions=["camera", "microphone"])

    def configure(route):
        original = route.fetch()
        route.fulfill(response=original, json={
            **original.json(), "homeserverList": [smoke.hs],
            "allowCustomHomeservers": False, "allowRegistration": False,
        })

    context.route(smoke.web + "/config.json", configure)
    context.add_init_script(smoke.FAKE_ANDROID_BRIDGE)
    page = smoke.skip_screen_copies(context.new_page())
    page.on("pageerror", lambda error: print("page error:", error, flush=True))
    return page


def open_room(page, room_id, section="home"):
    page.goto(f"{smoke.web}/{section}/{quote(room_id, safe='')}/")
    expect(page.get_by_role("button", name="Attach", exact=True)).to_be_visible(timeout=60000)


def wait_people(page, count):
    expect(page.locator("[data-call-status]")).to_have_text(
        re.compile(rf"^{count} (person|people) · \d+:\d\d$"), timeout=90000)


def group_call(browser):
    (user_a, pass_a), (user_b, pass_b) = smoke.users
    a = smoke.api_login(user_a, pass_a)
    b = smoke.api_login(user_b, pass_b)
    room_id = smoke.api("/createRoom", a["access_token"], {
        "name": f"standup {stamp}", "preset": "private_chat", "invite": [b["user_id"]],
        # As the app creates rooms: any member may join the call.
        "power_level_content_override": {"events": {"org.matrix.msc3401.call.member": 0}},
    })["room_id"]
    smoke.api("/join/" + quote(room_id, safe=""), b["access_token"], {})

    carol = phone(browser)
    dave = phone(browser, color_scheme="dark")
    smoke.login(carol, user_a, pass_a)
    smoke.login(dave, user_b, pass_b)
    open_room(carol, room_id)
    open_room(dave, room_id)

    # Carol starts a voice call from the bar's phone action: the call screen opens on top.
    carol.get_by_role("button", name="Start a call", exact=True).click()
    carol.get_by_role("dialog", name="Start a call").get_by_role(
        "button", name="Voice call", exact=True).click()
    screen = carol.locator("[data-call-screen]")
    expect(screen).to_be_visible(timeout=15000)
    wait_people(carol, 1)
    # Voice: faces, not video, and the controls are on.
    expect(carol.locator("[data-call-stage]")).to_have_count(0)
    expect(carol.locator("[data-call-person]")).to_have_count(1)
    expect(carol.get_by_role("button", name="Mute", exact=True)).to_have_attribute(
        "aria-pressed", "true")
    # The call screen paints the system bars petrol.
    carol.wait_for_function("""() => {
        const bars = [...window.__rimpoUiMessages].reverse().find((m) => m.type === 'bars');
        return bars && bars.statusColor.toLowerCase() === '#182c38';
    }""")
    shot(carol, "1-carol-alone")

    # Element Call may tell the room the call started: a card at the top, not a ringing screen.
    notice = dave.locator("[data-incoming-call]")
    banner = dave.locator("[data-call-banner]")
    expect(notice.or_(banner).first).to_be_visible(timeout=60000)
    if notice.count():
        expect(notice).to_contain_text("started a call")
        expect(dave.get_by_role("button", name="Accept")).to_have_count(0)
        shot(dave, "2-dave-notice")
        notice.get_by_role("button", name="Ignore", exact=True).click()
        expect(notice).to_have_count(0)

    # Dave sees who is in it under the room's bar, and joins.
    expect(banner).to_contain_text("Call in progress", timeout=60000)
    expect(banner).to_contain_text("1 person")
    expect(banner.locator("[data-call-face]")).to_have_count(1)
    shot(dave, "2-dave-banner")
    banner.get_by_role("button", name="Join", exact=True).click()
    expect(dave.locator("[data-call-screen]")).to_be_visible(timeout=15000)
    wait_people(dave, 2)
    wait_people(carol, 2)
    expect(carol.locator("[data-call-person]")).to_have_count(2)
    expect(dave.locator("[data-call-banner]")).to_have_count(0)
    shot(carol, "3-carol-two")
    shot(dave, "4-dave-two")

    # Mute shows on Carol's own face.
    carol.get_by_role("button", name="Mute", exact=True).click()
    expect(carol.get_by_role("button", name="Unmute", exact=True)).to_have_attribute(
        "aria-pressed", "false")
    expect(carol.locator(f"[data-call-person='{a['user_id']}']").get_by_label("Muted")).to_be_visible()

    # Back minimizes to the bar over the room; tapping it reopens the call.
    carol.go_back()
    expect(screen).to_have_count(0)
    bar = carol.locator("[data-call-bar]")
    expect(bar).to_be_visible()
    expect(bar).to_contain_text(f"standup {stamp}")
    expect(carol.get_by_role("button", name="Attach", exact=True)).to_be_visible()
    # The minimized bar runs up under the status bar in the light theme's deep green.
    carol.wait_for_function("""() => {
        const bars = [...window.__rimpoUiMessages].reverse().find((m) => m.type === 'bars');
        return bars && /^(#287d67|rgb\\(40, 125, 103\\))$/i.test(bars.statusColor)
            && bars.statusLightIcons;
    }""")
    shot(carol, "5-carol-bar")
    bar.get_by_role("button", name=re.compile("^Return to the call")).click()
    expect(screen).to_be_visible()

    # Camera on: the call's video takes the stage, with the embed placed over it.
    carol.get_by_role("button", name="Turn camera on", exact=True).click()
    stage = carol.locator("[data-call-stage]")
    expect(stage).to_be_visible(timeout=30000)
    embed = carol.locator("[data-call-embed-container]")
    expect(embed).to_be_visible()
    box, embed_box = stage.bounding_box(), embed.bounding_box()
    assert all(abs(box[k] - embed_box[k]) <= 1 for k in ("x", "y", "width", "height")), (
        box, embed_box)
    time.sleep(3)
    shot(carol, "6-carol-video")
    # Dave's screen follows: someone joined for video.
    expect(dave.locator("[data-call-stage]")).to_be_visible(timeout=30000)
    shot(dave, "7-dave-video")

    # Dave leaves: his screen closes, Carol is alone again, and Dave sees the banner.
    dave.get_by_role("button", name="Leave", exact=True).click()
    expect(dave.locator("[data-call-screen]")).to_have_count(0, timeout=30000)
    expect(dave.locator("[data-call-banner]")).to_be_visible(timeout=60000)
    wait_people(carol, 1)
    carol.get_by_role("button", name="Leave", exact=True).click()
    expect(screen).to_have_count(0, timeout=30000)
    expect(carol.locator("[data-call-bar]")).to_have_count(0)
    expect(dave.locator("[data-call-banner]")).to_have_count(0, timeout=60000)
    carol.context.close()
    dave.context.close()
    print("group call: banner, join, mute, minimize to bar, video stage, leave")


def direct_call(browser):
    (user_a, pass_a), (user_b, pass_b) = smoke.users
    a = smoke.api_login(user_a, pass_a)
    b = smoke.api_login(user_b, pass_b)
    room_id = smoke.api("/createRoom", a["access_token"], {
        "preset": "trusted_private_chat", "is_direct": True, "invite": [b["user_id"]],
    })["room_id"]
    smoke.api("/join/" + quote(room_id, safe=""), b["access_token"], {})
    for user, other in ((a, b), (b, a)):
        path = f"/user/{quote(user['user_id'], safe='')}/account_data/m.direct"
        smoke.api(path, user["access_token"], {other["user_id"]: [room_id]}, method="PUT")

    carol = phone(browser)
    dave = phone(browser)
    smoke.login(carol, user_a, pass_a)
    smoke.login(dave, user_b, pass_b)
    open_room(carol, room_id, "direct")
    dave.goto(smoke.web + "/home/")

    carol.get_by_role("button", name="Start a call", exact=True).click()
    carol.get_by_role("dialog", name="Start a call").get_by_role(
        "button", name="Video call", exact=True).click()
    expect(carol.locator("[data-call-screen]")).to_be_visible()

    # Dave's phone rings on a screen of its own, wherever he is.
    incoming = dave.locator("[data-incoming-call]")
    expect(incoming).to_be_visible(timeout=90000)
    expect(incoming).to_contain_text("Incoming video call")
    shot(dave, "8-dave-incoming")
    incoming.get_by_role("button", name="Accept", exact=True).click()
    expect(incoming).to_have_count(0)
    expect(dave.locator("[data-call-screen]")).to_be_visible()
    wait_people(dave, 2)
    time.sleep(3)
    shot(dave, "9-dave-direct-video")
    dave.get_by_role("button", name="Leave", exact=True).click()
    expect(dave.locator("[data-call-screen]")).to_have_count(0, timeout=30000)
    # A one-to-one call ends for both when one of them leaves.
    expect(carol.locator("[data-call-screen]")).to_have_count(0, timeout=30000)
    expect(carol.locator("[data-call-bar]")).to_have_count(0)
    carol.context.close()
    dave.context.close()
    print("direct call: video from the menu, incoming screen, accept, leave")


SCENARIOS = {"group_call": group_call, "direct_call": direct_call}

if __name__ == "__main__":
    only = os.environ.get("PHONE_SMOKE_ONLY")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=[
            "--use-fake-ui-for-media-stream",
            "--use-fake-device-for-media-stream",
        ])
        for name, scenario in SCENARIOS.items():
            if not only or name in only.split(","):
                scenario(browser)
        browser.close()
