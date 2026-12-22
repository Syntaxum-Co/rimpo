"""Voice messages between two people: recorded with Chromium's fake microphone, played by the other.

Run after tests/phone_smoke.py with the same environment (see HACKING.md). The fake microphone
beeps once a second, so levels and waveforms come from a real signal.
"""

import json
import os
import re
import sys
import time
import urllib.request
from urllib.parse import quote

from playwright.sync_api import TimeoutError as PlaywrightTimeout
from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
import phone_smoke as smoke  # noqa: E402  (reads the same environment)

VOICE = "org.matrix.msc3245.voice"
AUDIO = "org.matrix.msc1767.audio"

# Keeps every microphone stream the page opens, to check that each one is let go.
WATCH_MICROPHONE = """
window.__tracks = [];
const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
navigator.mediaDevices.getUserMedia = async (constraints) => {
  const stream = await open(constraints);
  window.__tracks.push(...stream.getTracks());
  return stream;
};
"""


def new_page(browser, viewport, microphone=True, **options):
    page = smoke.new_page(browser, viewport, **options)
    if microphone:
        page.context.grant_permissions(["microphone"], origin=smoke.web)
    page.context.add_init_script(WATCH_MICROPHONE)
    return page


def make_room(alice, bob, name, encrypted=False):
    state = [{"type": "m.room.encryption", "state_key": "",
              "content": {"algorithm": "m.megolm.v1.aes-sha2"}}] if encrypted else []
    room_id = smoke.api("/createRoom", alice["access_token"], {
        "name": f"{name}-{smoke.stamp}", "preset": "private_chat", "invite": [bob["user_id"]],
        "initial_state": state,
    })["room_id"]
    smoke.api("/join/" + quote(room_id, safe=""), bob["access_token"], {})
    return room_id


def skip_device_check(page):
    """The screen that asks to protect a new device covers the list, when the account has keys."""
    try:
        page.wait_for_url("**/verify/", timeout=15000)
    except PlaywrightTimeout:
        return
    page.get_by_role("button", name="Skip for now", exact=True).click()
    page.get_by_role("dialog", name="Skip verification?").get_by_role(
        "button", name="Skip", exact=True).click()
    page.wait_for_url("**/home/")


def open_room(page, room_id):
    page.goto(f"{smoke.web}/home/{quote(room_id, safe='')}/")
    expect(mic(page)).to_be_visible(timeout=60000)


def mic(page):
    return page.get_by_role("button", name="Record a voice message", exact=True)


def bar(page, phase):
    return page.locator(f"[data-voice-bar={phase}]")


def button(page, name):
    return page.locator("[data-voice-bar]").get_by_role("button", name=name, exact=True)


def message(page):
    return page.locator("[data-voice-message]").last


def expect_microphone_free(page):
    page.wait_for_function("window.__tracks.every((track) => track.readyState === 'ended')")


def last_events(user, room_id, count=1, event_type="m.room.message"):
    path = f"/rooms/{quote(room_id, safe='')}/messages?dir=b&limit=30"
    chunk = smoke.api(path, user["access_token"])["chunk"]
    return [event for event in chunk if event["type"] == event_type][:count]


def voice_events(user, room_id, total):
    """The room's `total` voice messages, newest first, once the server has them all."""
    for _ in range(40):
        events = [event for event in last_events(user, room_id, 30) if VOICE in event["content"]]
        if len(events) >= total:
            break
        time.sleep(0.25)
    assert len(events) == total, events
    return events


def play_and_check(page, voice):
    """Plays a message: the position moves, so the audio was fetched, decrypted and decoded."""
    slider = voice.get_by_role("slider", name="Position")
    voice.get_by_role("button", name="Play", exact=True).click()
    expect(voice.get_by_role("button", name="Pause", exact=True)).to_be_visible(timeout=20000)
    expect(slider).not_to_have_attribute("aria-valuenow", "0", timeout=10000)
    expect(voice.locator("[data-played]").first).to_be_attached()
    expect(voice.get_by_text("couldn’t be played")).to_have_count(0)


def desktop_plain_room(browser):
    """Desktop: click, pause, listen back, continue, send; the other person plays it on a phone
    without a service worker, as in the Android app."""
    (user, password), (other, other_password) = smoke.users
    alice, bob = smoke.api_login(user, password), smoke.api_login(other, other_password)
    room_id = make_room(alice, bob, "voice-plain")

    page = new_page(browser, smoke.DESKTOP)
    smoke.login(page, user, password)
    open_room(page, room_id)
    mic(page).click()
    expect(bar(page, "recording")).to_be_visible(timeout=10000)
    expect(page.get_by_role("status").filter(has_text="Recording")).to_be_attached()
    expect(button(page, "Send voice message")).to_be_focused()
    # The bars follow the microphone: the beep is louder than the silence between two.
    page.wait_for_timeout(2300)
    heights = page.locator("[data-voice-levels] > span").evaluate_all(
        "(bars) => bars.map((bar) => bar.getBoundingClientRect().height)")
    assert len(heights) > 15 and max(heights) > min(heights) * 2, heights
    smoke.shot(page, "voice-desktop-recording.png")

    button(page, "Pause and listen").click()
    review = bar(page, "review")
    expect(review).to_be_visible()
    play_and_check(page, review)
    smoke.shot(page, "voice-desktop-review.png")
    button(page, "Continue recording").click()
    expect(bar(page, "recording")).to_be_visible()
    page.wait_for_timeout(1200)
    page.keyboard.press("Enter")  # Send has the focus again.
    expect(page.locator("[data-voice-bar]")).to_have_count(0, timeout=20000)
    expect_microphone_free(page)
    expect(message(page)).to_be_visible()
    expect(mic(page)).to_be_visible()

    content = voice_events(alice, room_id, 1)[0]["content"]
    details = content[AUDIO]
    assert content["msgtype"] == "m.audio" and content[VOICE] == {}, content
    assert content["info"]["mimetype"] == "audio/ogg", content
    assert 3000 < details["duration"] < 9000, details
    assert content["info"]["duration"] == details["duration"], content
    waveform = details["waveform"]
    assert 30 < len(waveform) <= 100 and max(waveform) > 500, waveform
    assert all(isinstance(value, int) and 0 <= value <= 1024 for value in waveform), waveform
    assert "m.relates_to" not in content, content
    media = content["url"].removeprefix("mxc://")
    request = urllib.request.Request(f"{smoke.hs}/_matrix/client/v1/media/download/{media}",
                                     headers={"Authorization": f"Bearer {alice['access_token']}"})
    with urllib.request.urlopen(request) as response:
        assert response.read(4) == b"OggS"

    # Escape discards.
    mic(page).click()
    expect(bar(page, "recording")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("[data-voice-bar]")).to_have_count(0)
    expect(mic(page)).to_be_focused()
    expect_microphone_free(page)

    # The microphone gives way to text.
    page.locator("[data-editable-name=RoomInput]").click()
    page.keyboard.type("hello")
    expect(mic(page)).to_have_count(0)
    page.keyboard.press("Enter")
    expect(mic(page)).to_be_visible()

    # A second message, as a reply.
    page.locator("[data-message-id]", has_text="hello").hover()
    page.locator("[data-message-id]", has_text="hello").get_by_role(
        "button", name=re.compile("reply", re.I)).first.click()
    mic(page).click()
    expect(bar(page, "recording")).to_contain_text("Replying to")
    page.wait_for_timeout(1500)
    button(page, "Send voice message").click()
    expect(page.locator("[data-voice-bar]")).to_have_count(0, timeout=20000)
    expect(page.locator("[data-voice-message]")).to_have_count(2)
    reply = voice_events(alice, room_id, 2)[0]
    hello = next(event for event in last_events(alice, room_id, 30)
                 if event["content"].get("body") == "hello")
    assert reply["content"]["m.relates_to"] == {
        "m.in_reply_to": {"event_id": hello["event_id"]}}, reply
    expect(page.get_by_role("button", name="Cancel reply")).to_have_count(0)

    phone = new_page(browser, smoke.PHONE, service_workers="block", color_scheme="dark")
    smoke.login(phone, other, other_password)
    skip_device_check(phone)
    row = smoke.find_room_row(phone, f"voice-plain-{smoke.stamp}")
    expect(row).to_contain_text(re.compile(r"Voice message \(0:0\d\)"), timeout=30000)
    smoke.shot(phone, "voice-phone-list.png")
    open_room(phone, room_id)
    voices = phone.locator("[data-voice-message]")
    expect(voices).to_have_count(2)
    play_and_check(phone, voices.first)
    # One at a time: playing the second pauses the first.
    voices.last.get_by_role("button", name="Play", exact=True).click()
    expect(voices.last.get_by_role("button", name="Pause", exact=True)).to_be_visible(timeout=20000)
    expect(voices.first.get_by_role("button", name="Play", exact=True)).to_be_visible()
    # Scrub with the keyboard; the speed is shared by every voice message.
    slider = voices.first.get_by_role("slider", name="Position")
    slider.press("End")
    length = slider.get_attribute("aria-valuemax")
    expect(slider).to_have_attribute("aria-valuenow", length)
    slider.press("Home")
    expect(slider).to_have_attribute("aria-valuetext", re.compile(r"^0:00 of 0:0\d$"))
    voices.first.get_by_role("button", name="Speed 1×", exact=True).click()
    expect(voices.last.get_by_role("button", name="Speed 1.5×", exact=True)).to_be_visible()
    smoke.shot(phone, "voice-phone-timeline.png")
    page.context.close()
    phone.context.close()
    print("Voice, plain room: recorded, paused, reviewed, sent, replied; played on a phone.",
          flush=True)


def phone_encrypted_room(browser):
    """Phone: hold and lift to send in an encrypted room, and every other way out of a hold."""
    (user, password), (other, other_password) = smoke.users
    alice, bob = smoke.api_login(user, password), smoke.api_login(other, other_password)
    room_id = make_room(alice, bob, "voice-secret", encrypted=True)
    listener = new_page(browser, smoke.DESKTOP, color_scheme="dark")
    smoke.login(listener, other, other_password)
    listener.goto(f"{smoke.web}/home/{quote(room_id, safe='')}/")
    expect(mic(listener)).to_be_visible(timeout=60000)

    phone = new_page(browser, smoke.PHONE)
    smoke.login(phone, user, password)
    # From the list, so that back stays in the app instead of reloading it.
    smoke.find_room_row(phone, f"voice-secret-{smoke.stamp}").click()
    expect(mic(phone)).to_be_visible(timeout=60000)
    expect(mic(phone)).to_have_css("width", "48px")

    def press():
        # The screen may still be sliding in: press where the button comes to rest.
        box, before = mic(phone).bounding_box(), None
        while box != before:
            phone.wait_for_timeout(100)
            box, before = mic(phone).bounding_box(), box
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        phone.mouse.move(x, y)
        phone.mouse.down()
        expect(bar(phone, "recording")).to_contain_text("Slide to cancel", timeout=10000)
        return x, y

    def sent():
        return len(last_events(alice, room_id, 30, "m.room.encrypted"))

    # Slide left: gone, nothing sent, and lifting the finger later does nothing.
    x, y = press()
    phone.wait_for_timeout(700)
    phone.mouse.move(x - 60, y, steps=4)
    smoke.shot(phone, "voice-phone-hold.png")
    phone.mouse.move(x - 140, y, steps=4)
    expect(phone.locator("[data-voice-bar]")).to_have_count(0)
    phone.mouse.up()
    expect_microphone_free(phone)

    # Slide up: locked; the finger can go. Then discard.
    x, y = press()
    phone.mouse.move(x, y - 100, steps=5)
    phone.mouse.up()
    expect(button(phone, "Send voice message")).to_be_visible()
    phone.wait_for_timeout(1500)
    smoke.shot(phone, "voice-phone-locked.png")
    button(phone, "Discard recording").click()
    expect(phone.locator("[data-voice-bar]")).to_have_count(0)
    expect_microphone_free(phone)

    # A tap starts a recording with buttons. Leaving the room lets go of the microphone and
    # keeps the recording.
    mic(phone).click()
    expect(button(phone, "Pause and listen")).to_be_visible(timeout=10000)
    phone.wait_for_timeout(1200)
    phone.go_back()
    expect(phone.get_by_role("navigation", name="Primary")).to_be_visible()
    expect_microphone_free(phone)
    smoke.find_room_row(phone, f"voice-secret-{smoke.stamp}").click()
    expect(bar(phone, "review")).to_be_visible(timeout=20000)
    expect(button(phone, "Continue recording")).to_have_count(0)
    smoke.shot(phone, "voice-phone-review.png")
    button(phone, "Discard recording").click()
    assert sent() == 0, "a discarded recording was sent"

    # Hold and lift: sent, encrypted.
    press()
    phone.wait_for_timeout(2600)
    phone.mouse.up()
    expect(phone.locator("[data-voice-bar]")).to_have_count(0, timeout=20000)
    expect_microphone_free(phone)
    expect(message(phone)).to_be_visible()
    expect(message(listener)).to_be_visible(timeout=30000)
    event = last_events(alice, room_id, 1, "m.room.encrypted")[0]
    assert "voice" not in json.dumps(event["content"]).lower(), event
    play_and_check(listener, message(listener))
    smoke.shot(listener, "voice-desktop-timeline.png")
    listener.context.close()
    phone.context.close()
    print("Voice, encrypted room: hold, cancel, lock, tap, leave and return; played on desktop.",
          flush=True)


def failures(browser):
    """Denied microphone, and an upload that fails, is stopped and is tried again."""
    (user, password), (other, other_password) = smoke.users
    alice, bob = smoke.api_login(user, password), smoke.api_login(other, other_password)
    room_id = make_room(alice, bob, "voice-failures")

    for name, viewport in (("desktop", smoke.DESKTOP), ("phone", smoke.PHONE)):
        denied = new_page(browser, viewport, microphone=False)
        smoke.login(denied, user, password)
        open_room(denied, room_id)
        mic(denied).click()
        expect(bar(denied, "problem").get_by_role("alert")).to_contain_text(
            "The microphone is blocked", timeout=10000)
        smoke.shot(denied, f"voice-{name}-denied.png")
        denied.context.grant_permissions(["microphone"], origin=smoke.web)
        button(denied, "Try again").click()
        expect(bar(denied, "recording")).to_be_visible(timeout=10000)
        button(denied, "Discard recording").click()
        expect_microphone_free(denied)
        denied.context.close()

    page = new_page(browser, smoke.PHONE)
    smoke.login(page, user, password)
    open_room(page, room_id)
    uploads = re.compile(r"/_matrix/media/v3/upload")
    page.route(uploads, lambda route: route.abort())
    mic(page).click()
    expect(bar(page, "recording")).to_be_visible(timeout=10000)
    page.wait_for_timeout(1200)
    button(page, "Send voice message").click()
    failed = bar(page, "failed")
    expect(failed.get_by_role("alert")).to_contain_text("Your recording is safe here")
    expect_microphone_free(page)
    play_and_check(page, failed)
    smoke.shot(page, "voice-phone-failed.png")

    # A slow upload can be stopped, and gives the recording back.
    page.unroute(uploads)
    held = []
    page.route(uploads, lambda route: held.append(route))
    button(page, "Try again").click()
    expect(bar(page, "sending")).to_be_visible()
    smoke.shot(page, "voice-phone-sending.png")
    button(page, "Stop sending").click()
    expect(bar(page, "review")).to_be_visible()
    for route in held:
        route.abort()
    page.unroute(uploads)
    assert not last_events(alice, room_id), "a failed upload sent a message"
    button(page, "Send voice message").click()
    expect(page.locator("[data-voice-bar]")).to_have_count(0, timeout=20000)
    expect(message(page)).to_be_visible()
    voice_events(alice, room_id, 1)
    page.context.close()
    print("Voice failures: denied microphone, failed, stopped and retried upload.", flush=True)


SCENARIOS = [desktop_plain_room, phone_encrypted_room, failures]

if __name__ == "__main__":
    with sync_playwright() as p:
        chromium = os.environ.get("MATRIX_TEST_CHROMIUM")
        # Playwright's default headless shell has no microphone, not even a simulated one: ask for
        # the whole browser.
        channel = os.environ.get("MATRIX_TEST_BROWSER_CHANNEL", None if chromium else "chromium")
        browser = p.chromium.launch(channel=channel, executable_path=chromium,
                                    args=["--use-fake-device-for-media-stream"])
        try:
            only = os.environ.get("PHONE_SMOKE_ONLY")  # a scenario name, to run just that one
            for scenario in SCENARIOS:
                if only and scenario.__name__ != only:
                    continue
                scenario(browser)
        finally:
            browser.close()
