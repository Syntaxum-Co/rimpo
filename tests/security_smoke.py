"""Device verification, key backup recovery and authenticated media against a real homeserver.

Each scenario prepares its own accounts, so any of them runs alone. Run after
tests/phone_smoke.py with the same environment (see HACKING.md): the second user's cross-signing
is reset and that user's other sessions are signed out.
"""

import base64
import json
import os
import re
import secrets
import struct
import sys
import threading
import urllib.error
import urllib.request
import uuid
import zlib
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import quote, urlsplit

from playwright.sync_api import expect, sync_playwright
from signedjson.key import decode_verify_key_bytes
from signedjson.sign import verify_signed_json

sys.path.insert(0, os.path.dirname(__file__))
import phone_smoke as smoke  # noqa: E402  (reads the same environment)

api, hs, web = smoke.api, smoke.hs, smoke.web
DESKTOP, PHONE = smoke.DESKTOP, smoke.PHONE
stamp = uuid.uuid4().hex[:6]
ENCRYPTED = [{"type": "m.room.encryption", "state_key": "",
              "content": {"algorithm": "m.megolm.v1.aes-sha2"}}]
UNREADABLE = "Unable to decrypt message"
BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


# Accounts, rooms and keys, straight from the server.

def device_ids(auth):
    return [d["device_id"] for d in api("/devices", auth["access_token"])["devices"]]


def sign_out_everywhere(user, password):
    """Signs in through the API and deletes every other session of the account."""
    auth = smoke.api_login(user, password)
    others = [d for d in device_ids(auth) if d != auth["device_id"]]
    if others:
        try:
            api("/delete_devices", auth["access_token"], {"devices": others})
        except urllib.error.HTTPError as error:
            if error.code != 401:
                raise
            session = json.load(error)["session"]
            api("/delete_devices", auth["access_token"], {"devices": others, "auth": {
                "type": "m.login.password", "session": session, "password": password,
                "identifier": {"type": "m.id.user", "user": user}}})
    assert device_ids(auth) == [auth["device_id"]]
    return auth


def create_room(owner, name, member=None, encrypted=True):
    room = api("/createRoom", owner["access_token"], {
        "name": name, "preset": "private_chat",
        "invite": [member["user_id"]] if member else [],
        "initial_state": ENCRYPTED if encrypted else [],
    })["room_id"]
    if member:
        api("/join/" + quote(room, safe=""), member["access_token"], {})
    return room


def events_of(auth, room, kind):
    path = f"/rooms/{quote(room, safe='')}/messages?dir=b&limit=50"
    return [e for e in api(path, auth["access_token"])["chunk"] if e["type"] == kind]


def signed_by(signed, user_id, public_key):
    """Whether `signed` carries a signature by this key. A present but invalid one raises."""
    key_id = "ed25519:" + public_key
    if key_id not in signed.get("signatures", {}).get(user_id, {}):
        return False
    padded = public_key + "=" * (-len(public_key) % 4)
    verify_signed_json(signed, user_id, decode_verify_key_bytes(key_id, base64.b64decode(padded)))
    return True


def device_is_cross_signed(auth, device_id):
    """Checks the chain the server hands out: master key -> self-signing key -> device."""
    user_id = auth["user_id"]
    keys = api("/keys/query", auth["access_token"], {"device_keys": {user_id: []}})
    (master,) = keys["master_keys"][user_id]["keys"].values()
    self_signing = keys["self_signing_keys"][user_id]
    assert signed_by(self_signing, user_id, master), "the master key did not sign the other key"
    (self_signing_key,) = self_signing["keys"].values()
    return signed_by(keys["device_keys"][user_id][device_id], user_id, self_signing_key)


def wrong_recovery_key():
    """A well-formed recovery key (prefix and parity are right) for some other secret."""
    raw = b"\x8b\x01" + secrets.token_bytes(32)
    parity = 0
    for byte in raw:
        parity ^= byte
    number, text = int.from_bytes(raw + bytes([parity]), "big"), ""
    while number:
        number, digit = divmod(number, 58)
        text = BASE58[digit] + text
    return " ".join(re.findall(".{1,4}", text))


# The client.

def device_id_of(page):
    return page.evaluate("localStorage.getItem('cinny_device_id')")


def access_token_of(page):
    return page.evaluate("localStorage.getItem('cinny_access_token')")


def open_room(page, room):
    page.goto(f"{web}/home/{quote(room, safe='')}/")
    page.locator("[contenteditable=true]").first.wait_for(timeout=60000)


def send_text(page, text):
    editor = page.locator("[contenteditable=true]").first
    editor.fill(text)
    editor.press("Enter")
    expect(page.get_by_text(text, exact=True)).to_be_visible(timeout=30000)


def open_devices(page):
    page.get_by_role("button", name="Settings", exact=True).click(timeout=60000)
    page.get_by_role("button", name="Devices", exact=True).click()


def desktop_session(browser, user, password):
    page = smoke.new_page(browser, DESKTOP)
    smoke.login(page, user, password)
    return page


def wait_for_backup(auth, sessions):
    """Waits until the server's key backup holds this many room keys."""
    smoke.poll_api(
        lambda: api("/room_keys/version", auth["access_token"])["count"] >= sessions,
        f"{sessions} room key(s) in the backup")


def ask_to_verify(first, auth, second):
    """The first session asks the second one to verify, from its device list."""
    device, name = device_id_of(second), f"Second {uuid.uuid4().hex[:6]}"
    api(f"/devices/{quote(device, safe='')}", auth["access_token"], {"display_name": name},
        method="PUT")
    verify = first.get_by_text(name, exact=True).locator(
        "xpath=following::button[normalize-space()='Verify'][1]")
    # An open list does not refresh, so reopen it until it has the new session and its keys.
    for attempt in range(4):
        first.goto(web + "/home/")
        open_devices(first)
        try:
            expect(verify).to_be_visible(timeout=10000)
            break
        except AssertionError:
            if attempt == 3:
                raise
    verify.click()
    expect(first.get_by_text("Please accept the request from other device.")).to_be_visible()


def compared_emoji(page):
    """The names and glyphs the comparison shows, in order."""
    prompt = page.get_by_text("Confirm the emoji below are displayed on both devices",
                              exact=False)
    expect(prompt).to_be_visible(timeout=30000)
    shown = prompt.locator("xpath=following-sibling::*[1]").inner_text().split("\n")
    return [part.strip() for part in shown if part.strip()]


def emoji_verification(browser):
    """Two sessions of one user compare emoji and both end up verified."""
    user, password = smoke.users[1]
    auth = sign_out_everywhere(user, password)
    room = create_room(auth, f"Verified {stamp}")
    first = desktop_session(browser, user, password)
    smoke.set_up_secure_messaging(first, password)
    assert device_is_cross_signed(auth, device_id_of(first))
    history = f"Written before the second session {stamp}"
    open_room(first, room)
    send_text(first, history)
    wait_for_backup(auth, 1)

    second = desktop_session(browser, user, password)
    open_room(second, room)
    expect(second.get_by_text(UNREADABLE)).to_be_visible(timeout=30000)
    open_devices(second)
    expect(second.get_by_text("Unverified", exact=True).first).to_be_visible(timeout=30000)
    assert not device_is_cross_signed(auth, device_id_of(second))

    ask_to_verify(first, auth, second)
    second.get_by_role("button", name="Accept", exact=True).click(timeout=30000)
    ours, theirs = compared_emoji(first), compared_emoji(second)
    assert len(ours) == 14 and ours == theirs, (ours, theirs)
    first.get_by_role("button", name="They Match", exact=True).click()
    # One answer is not enough.
    expect(first.get_by_role("button", name="They Match", exact=True)).to_be_disabled()
    assert not device_is_cross_signed(auth, device_id_of(second))
    second.get_by_role("button", name="They Match", exact=True).click()
    for page in (first, second):
        expect(page.get_by_text("Your device is verified.")).to_be_visible(timeout=30000)
        page.get_by_role("button", name="Okay", exact=True).click()
        # The account's badge: this session is verified and so is every other one.
        expect(page.get_by_text("Verified", exact=True)).to_be_visible(timeout=30000)
        expect(page.get_by_text("Unverified", exact=False)).to_have_count(0)
    for page in (first, second):
        assert device_is_cross_signed(auth, device_id_of(page))
    # The verified session is given the backup key by the first one, so it reads the history.
    open_room(second, room)
    expect(second.get_by_text(history, exact=True)).to_be_visible(timeout=30000)
    second.context.close()
    first.context.close()
    print("Emoji verification: same emoji, both sessions verified, signatures valid on the "
          "server, history readable.", flush=True)


def verification_refused(browser):
    """Different emoji, or a request withdrawn, leave the second session unverified."""
    user, password = smoke.users[1]
    auth = sign_out_everywhere(user, password)
    first = desktop_session(browser, user, password)
    smoke.set_up_secure_messaging(first, password)
    second = desktop_session(browser, user, password)
    open_devices(second)

    ask_to_verify(first, auth, second)
    second.get_by_role("button", name="Accept", exact=True).click(timeout=30000)
    assert compared_emoji(first) == compared_emoji(second)
    second.get_by_role("button", name="Do not Match", exact=True).click()
    for page in (first, second):
        expect(page.get_by_role("button", name="They Match", exact=True)).to_have_count(
            0, timeout=30000)
        expect(page.get_by_text("Your device is verified.")).to_have_count(0)
    first.get_by_role("button", name="Close", exact=True).click()
    second.reload()
    open_devices(second)
    expect(second.get_by_text("Unverified", exact=True).first).to_be_visible(timeout=30000)
    assert not device_is_cross_signed(auth, device_id_of(second))
    second.context.close()

    # A phone asks, and withdraws the request before the other session answers.
    phone = smoke.new_page(browser, PHONE)
    smoke.login(phone, user, password)
    phone.wait_for_url("**/verify/", timeout=60000)
    phone.get_by_role("button", name="Confirm on another device", exact=True).click()
    accept = first.get_by_role("button", name="Accept", exact=True)
    expect(accept).to_be_visible(timeout=30000)
    phone.get_by_role("button", name="Cancel", exact=True).click()
    expect(accept).to_have_count(0, timeout=30000)
    expect(first.get_by_text("Verification has been canceled.")).to_be_visible()
    expect(phone.get_by_role("button", name="Use recovery key", exact=True)).to_be_visible()
    assert not device_is_cross_signed(auth, device_id_of(phone))
    phone.context.close()
    first.context.close()
    print("Mismatched emoji and a withdrawn request leave the session unverified.", flush=True)


def recover_on(browser, viewport, room, messages, recovery_key):
    """Signs in with no other session online and recovers the history with the key."""
    user, password = smoke.users[1]
    auth = sign_out_everywhere(user, password)
    page = smoke.new_page(browser, viewport)
    smoke.login(page, user, password)
    phone = viewport is PHONE
    if phone:
        page.wait_for_url("**/verify/", timeout=60000)
    device = device_id_of(page)
    # Besides this session there is only the API sign-in, which has no encryption keys.
    assert sorted(device_ids(auth)) == sorted([auth["device_id"], device])

    def unreadable():
        expect(page.get_by_text(UNREADABLE)).to_have_count(len(messages), timeout=30000)
        for message in messages:
            expect(page.get_by_text(message, exact=True)).to_have_count(0)

    open_room(page, room)
    unreadable()
    if phone:
        page.goto(web + "/verify/")
        page.get_by_role("button", name="Use recovery key", exact=True).click(timeout=60000)
        field = page.get_by_role("textbox", name="Recovery key")
        submit = page.get_by_role("button", name="Continue", exact=True)
        rejected = page.get_by_text("doesn’t match", exact=False)
    else:
        open_devices(page)
        page.get_by_role("button", name="Verify Manually", exact=True).click(timeout=30000)
        field = page.locator("input[name=recoveryKeyInput]")
        submit = page.get_by_role("button", name="Verify", exact=True)
        rejected = page.get_by_text("Invalid recovery key.")
    field.fill(wrong_recovery_key())
    submit.click()
    expect(rejected).to_be_visible(timeout=30000)
    assert not device_is_cross_signed(auth, device)
    open_room(page, room)
    unreadable()

    if phone:
        page.goto(web + "/verify/")
        page.get_by_role("button", name="Use recovery key", exact=True).click(timeout=60000)
    else:
        open_devices(page)
        page.get_by_role("button", name="Verify Manually", exact=True).click(timeout=30000)
    field.fill(recovery_key)
    submit.click()
    if phone:
        page.wait_for_url("**/home/", timeout=60000)
        open_room(page, room)
    else:
        expect(page.get_by_text("Verified", exact=True)).to_be_visible(timeout=60000)
        page.keyboard.press("Escape")  # the open timeline behind Settings recovers by itself
    for message in messages:
        expect(page.get_by_text(message, exact=True)).to_be_visible(timeout=60000)
    expect(page.get_by_text(UNREADABLE)).to_have_count(0)
    assert device_is_cross_signed(auth, device)
    page.reload()
    for message in messages:
        expect(page.get_by_text(message, exact=True)).to_be_visible(timeout=60000)
    page.context.close()


def backup_recovery(browser):
    """The recovery key alone brings back history written before this session existed."""
    (other, other_password), (user, password) = smoke.users
    alice = smoke.api_login(other, other_password)
    bob = sign_out_everywhere(user, password)
    room = create_room(alice, f"Recovered {stamp}", bob)
    first = desktop_session(browser, user, password)
    recovery_key = smoke.set_up_secure_messaging(first, password)
    sender = desktop_session(browser, other, other_password)
    messages = [f"Old message from alice {stamp}", f"Old message from bob {stamp}"]
    open_room(first, room)
    open_room(sender, room)
    send_text(sender, messages[0])
    expect(first.get_by_text(messages[0], exact=True)).to_be_visible(timeout=45000)
    send_text(first, messages[1])
    wait_for_backup(bob, 2)  # one room key per sender
    assert len(events_of(bob, room, "m.room.encrypted")) == 2
    assert not events_of(bob, room, "m.room.message")
    sender.context.close()
    first.context.close()
    for viewport in (DESKTOP, PHONE):
        recover_on(browser, viewport, room, messages, recovery_key)
    print("Recovery key: a wrong key is rejected, the right one restores old messages with no "
          "other session online, on desktop and phone.", flush=True)


# Authenticated media.

def png(width, height):
    """A small valid PNG whose size tells it apart."""
    def chunk(kind, data):
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    row = b"\0" + secrets.token_bytes(3) * width
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(row * height)) + chunk(b"IEND", b""))


@contextmanager
def recording_server(respond):
    """A local HTTP server that records (method, target, Authorization) of every request."""
    seen = []

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def handle_any(self):
            length = int(self.headers.get("Content-Length") or 0)
            body = self.rfile.read(length) if length else None
            seen.append((self.command, self.path, self.headers.get("Authorization")))
            status, headers, data = respond(self, body)
            try:
                self.send_response(status)
                for name, value in headers:
                    self.send_header(name, value)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass  # the page went away during a long poll

        do_GET = do_POST = do_PUT = do_DELETE = do_OPTIONS = handle_any

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        yield f"http://127.0.0.1:{server.server_port}", seen
    finally:
        server.shutdown()
        server.server_close()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


direct = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect)


def fetch(url, token=None, method="GET", headers=(), body=None):
    """(status, headers, body) without following redirects or raising on errors."""
    request = urllib.request.Request(url, data=body, method=method, headers=dict(headers))
    if token:
        request.add_header("Authorization", "Bearer " + token)
    try:
        response = direct.open(request, timeout=120)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, response.headers.items(), response.read()


def media_path(mxc):
    return "/_matrix/client/v1/media/download/" + mxc.removeprefix("mxc://")


def send_image(page, name, data):
    """Uploads and sends an image from the phone's attach sheet; returns its mxc URI."""
    page.get_by_role("button", name="Attach", exact=True).click()
    sheet = page.get_by_role("dialog", name="Attach")
    with page.expect_file_chooser() as chooser:
        sheet.get_by_role("button", name="File", exact=True).click()
    with page.expect_response(lambda r: "/media/v3/upload" in r.url
                              and r.request.method == "POST") as upload:
        chooser.value.set_files({"name": name, "mimeType": "image/png", "buffer": data})
    assert upload.value.ok
    uri = upload.value.json()["content_uri"]
    page.get_by_role("button", name="Send", exact=True).first.click(timeout=30000)
    return uri


def expect_image(page, name, size):
    """The image is on screen, decoded, at its real size."""
    image = page.get_by_role("img", name=name, exact=True)
    expect(image).to_be_visible(timeout=45000)
    page.wait_for_function(
        """([name, width, height]) => [...document.images].some((image) =>
             image.alt === name && image.complete && image.naturalWidth === width
             && image.naturalHeight === height)""", arg=[name, *size], timeout=30000)
    return image


def media_with(browser, service_worker):
    """Images in plain and encrypted rooms, and who gets the access token."""
    (user, password), (other, other_password) = smoke.users
    alice = smoke.api_login(user, password)
    bob = smoke.api_login(other, other_password)
    label = "worker" if service_worker else "page"
    redirected = {}

    def stranger(handler, _body):
        return 200, [("Content-Type", "image/png"), ("Access-Control-Allow-Origin", "*"),
                     ("Access-Control-Allow-Headers", "*, Authorization")], png(21, 34)

    def homeserver(handler, body):
        # Everything goes to the real server, but one picture is said to be on another host.
        path = urlsplit(handler.path).path
        if handler.command == "GET" and path in redirected and handler.headers.get("Authorization"):
            return 307, [("Location", redirected[path]),
                         ("Access-Control-Allow-Origin", "*")], b""
        drop = {"host", "connection", "content-length", "accept-encoding"}
        headers = [(k, v) for k, v in handler.headers.items() if k.lower() not in drop]
        status, answer, data = fetch(hs + handler.path, method=handler.command,
                                     headers=headers, body=body)
        drop = {"connection", "content-length", "transfer-encoding", "date", "server"}
        return status, [(k, v) for k, v in answer if k.lower() not in drop], data

    with recording_server(stranger) as (elsewhere, strange), \
            recording_server(homeserver) as (home, seen):
        workers = "allow" if service_worker else "block"
        config = {"homeserverList": [home]}
        sender = smoke.new_page(browser, PHONE, config, service_workers=workers)
        smoke.login(sender, user, password)
        reader = smoke.new_page(browser, DESKTOP, config, service_workers=workers)
        smoke.login(reader, other, other_password)
        for page in (sender, reader):
            if service_worker:
                page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=30000)
            else:
                assert not page.evaluate("!!navigator.serviceWorker?.controller")
        token = "Bearer " + access_token_of(reader)

        for encrypted in (False, True):
            kind = "sealed" if encrypted else "plain"
            size = (89, 55) if encrypted else (144, 89)
            name, data = f"{label}-{kind}-{stamp}.png", png(*size)
            room = create_room(alice, f"Media {label} {kind} {stamp}", bob, encrypted)
            open_room(sender, room)
            open_room(reader, room)
            uri = send_image(sender, name, data)
            for page in (sender, reader):
                expect_image(page, name, size)

            path = media_path(uri)
            requests = [r for r in seen if r[0] == "GET" and urlsplit(r[1]).path == path]
            assert any(auth == token for _, _, auth in requests), "the reader never fetched it"
            assert all(auth for _, _, auth in requests), "a request without the token"
            assert not any("access_token" in target for _, target, _ in requests)
            # The server refuses the picture without a token, also on the old endpoint.
            status, _, refusal = fetch(hs + path)
            assert status == 401 and json.loads(refusal)["errcode"] == "M_MISSING_TOKEN"
            legacy = "/_matrix/media/v3/download/" + uri.removeprefix("mxc://")
            assert fetch(hs + legacy)[0] == 404
            status, _, stored = fetch(hs + path, bob["access_token"])
            assert status == 200
            assert (stored == data) is not encrypted, "encrypted rooms store only ciphertext"
            assert bool(events_of(bob, room, "m.room.encrypted")) is encrypted
            assert bool(events_of(bob, room, "m.room.message")) is not encrypted

        # A homeserver may redirect media to another host. The token must stay behind.
        moved = f"{label}-moved-{stamp}.png"
        uri = smoke.upload_png(alice["access_token"], png(21, 34))
        redirected[media_path(uri)] = elsewhere + "/bucket/picture.png"
        room = create_room(alice, f"Media {label} moved {stamp}", bob, encrypted=False)
        api(f"/rooms/{quote(room, safe='')}/send/m.room.message/{moved}", alice["access_token"],
            {"msgtype": "m.image", "body": moved, "url": uri,
             "info": {"mimetype": "image/png", "w": 21, "h": 34}}, method="PUT")
        open_room(reader, room)
        if service_worker:
            expect_image(reader, moved, (21, 34))
            assert [r[1] for r in strange] == ["/bucket/picture.png"], strange
        else:
            # The page cannot tell where a redirect leads, so it does not follow it.
            expect(reader.get_by_role("button", name="Retry")).to_be_visible(timeout=30000)
        # Nor does another host get it by using the same path as the media endpoint.
        copied = elsewhere + media_path(uri)
        reader.evaluate("""async (url) => {
            await (await fetch(url)).blob();
            const image = new Image();
            image.src = url + '?image';
            await image.decode();
        }""", copied)
        targets = [r[1] for r in strange]
        assert media_path(uri) in targets and media_path(uri) + "?image" in targets, targets
        assert not any(auth for _, _, auth in strange), "another host received the token"
        assert not any("/_matrix/media/v3/download" in r[1] or "/_matrix/media/v3/thumbnail" in r[1]
                       for r in seen), "the client used the unauthenticated endpoint"
        secret = token.removeprefix("Bearer ")
        assert not any(secret in target for _, target, _ in strange + seen)
        sender.context.close()
        reader.context.close()
    print(f"Authenticated media, token added by the {label}: plain and encrypted images shown, "
          "refused without a token, token kept from other hosts.", flush=True)


def media_service_worker(browser):
    media_with(browser, True)


def media_without_worker(browser):
    media_with(browser, False)


SCENARIOS = [emoji_verification, verification_refused, backup_recovery, media_service_worker,
             media_without_worker]

if __name__ == "__main__":
    only = os.environ.get("SECURITY_SMOKE_ONLY")  # a scenario name, to run just that one
    assert not only or only in [s.__name__ for s in SCENARIOS], f"no scenario named {only}"
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=os.environ.get("MATRIX_TEST_BROWSER_CHANNEL"),
                                    executable_path=os.environ.get("MATRIX_TEST_CHROMIUM"))
        print("Chromium", browser.version, flush=True)
        try:
            for scenario in SCENARIOS:
                if not only or scenario.__name__ == only:
                    scenario(browser)
        finally:
            browser.close()
