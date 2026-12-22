"""Run the compiled client against a disposable Matrix homeserver."""

import json
import os
import re
import urllib.request
import uuid
from urllib.parse import quote
from playwright.sync_api import expect, sync_playwright

hs = os.environ["MATRIX_TEST_HOMESERVER"].rstrip("/")
web = os.environ.get("MATRIX_TEST_CLIENT", "http://127.0.0.1:3000").rstrip("/")
# The sign-in screens show the server without its scheme.
SERVER_LABEL = hs.split("://", 1)[-1]
test_users = [
    (os.environ["MATRIX_TEST_USER_1"], os.environ["MATRIX_TEST_PASSWORD_1"], {"width": 1280, "height": 800}),
    (os.environ["MATRIX_TEST_USER_2"], os.environ["MATRIX_TEST_PASSWORD_2"], {"width": 390, "height": 844}),
]
stamp = uuid.uuid4().hex[:8]
agent_provider = os.environ.get("MATRIX_TEST_AGENT_PROVIDER", "openrouter")
provider_name = {"openrouter": "OpenRouter", "anthropic": "Anthropic"}[agent_provider]
provider_disclosure = (
    "OpenRouter and the selected model provider"
    if agent_provider == "openrouter"
    else f"the agent’s instructions to {provider_name}"
)

def api(path, token=None, payload=None, method=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(hs + '/_matrix/client/v3' + path,
        data=json.dumps(payload).encode() if payload is not None else None, headers=headers, method=method)
    with urllib.request.urlopen(req) as response:
        return json.load(response)

def has_secure_messaging(auth):
    """Whether the account has cross-signing keys (tests/phone_smoke.py sets them up for user 2)."""
    keys = api("/keys/query", auth["access_token"], {"device_keys": {auth["user_id"]: []}})
    return auth["user_id"] in keys.get("master_keys", {})

def skip_phone_verification(page):
    """A new phone session of such an account first lands on "Protect this device"."""
    page.wait_for_url("**/verify/", timeout=60000)
    page.get_by_role("button", name="Skip for now", exact=True).click()
    page.get_by_role("dialog", name="Skip verification?").get_by_role(
        "button", name="Skip", exact=True).click()
    page.wait_for_url("**/home/")

def choose_phone_entry(page, entry):
    """Picks a space (or Other rooms) in the phone space switcher."""
    page.get_by_role("banner").get_by_role("button", name=re.compile("switch space")).click(timeout=60000)
    sheet = page.get_by_role("dialog", name="Your spaces")
    sheet.get_by_role("button", name=re.compile("^" + re.escape(entry))).click()
    expect(sheet).to_have_count(0)
    # The header's title is the chosen entry, and tapping it opens the switcher.
    expect(page.get_by_role("banner").get_by_role(
        "button", name=entry + ", switch space", exact=True)).to_be_visible()

def exercise_agent_request(page, room, user, agent):
    room_path = "/rooms/" + quote(room, safe="")
    button = page.get_by_role("button", name="Ask an agent")
    button.click()
    dialog = page.get_by_role("dialog", name="Ask an agent")
    expect(dialog.get_by_text(provider_disclosure, exact=False)).to_be_visible()
    expect(dialog.get_by_role("button", name=f"Send to {provider_name}")).to_be_disabled()
    prompt = f"Organize this note {stamp}"
    dialog.get_by_label("Request").fill(prompt)
    with page.expect_response(
        lambda response: "/send/m.room.message/" in response.url and response.request.method == "PUT"
    ) as request:
        dialog.get_by_role("button", name=f"Send to {provider_name}").click()
    assert request.value.ok
    content = request.value.request.post_data_json
    assert content["body"] == f"--{agent_provider} " + prompt
    assert content["m.mentions"] == {"user_ids": [agent["user_id"]]}
    expect(dialog).to_have_count(0)

    answer = f"Agent response {stamp}"
    answer_id = api(
        f"{room_path}/send/m.room.message/{stamp}-answer",
        agent["access_token"],
        {"msgtype": "m.notice", "body": answer},
        method="PUT",
    )["event_id"]
    report = {
        "version": 1,
        "status": "completed",
        "provider": agent_provider,
        "model": "test/model",
        "execution_id": "a" * 64,
        "m.relates_to": {"rel_type": "m.reference", "event_id": answer_id},
    }
    api(
        f"{room_path}/send/com.rimpo.agent.report/{stamp}-forged",
        user["access_token"],
        {**report, "model": "test/spoof"},
        method="PUT",
    )
    api(
        f"{room_path}/send/com.rimpo.agent.report/{stamp}-report",
        agent["access_token"],
        report,
        method="PUT",
    )
    expect(page.get_by_text(f"{provider_name} · test/model", exact=True)).to_be_visible(timeout=30000)
    expect(page.get_by_text(f"{provider_name} · test/spoof", exact=True)).to_have_count(0)
    expect(page.get_by_text(answer, exact=True)).to_be_visible()
    # The loaded answer carries the AI badge and provider line, so the report card is hidden.
    expect(page.get_by_text("AI", exact=True)).to_be_visible()
    expect(page.get_by_text(answer, exact=True)).to_have_count(1)
    expect(page.get_by_role("button", name="View answer")).to_have_count(0)
    print("Agent request, trusted report and answer label verified", flush=True)


def exercise_registration_policy(browser, requires_captcha):
    context = browser.new_context(locale="en-US")

    def configure(route):
        original = route.fetch()
        route.fulfill(response=original, json={
            **original.json(), "homeserverList": [hs],
            "allowCustomHomeservers": False, "allowRegistration": True,
        })

    submitted_stages = []
    flows = [{"stages": ["m.login.recaptcha"]}]
    if not requires_captcha:
        flows.append({"stages": ["m.login.dummy"]})

    def registration_response(route):
        # Test only the UIA selection. A real registration request is never forwarded.
        cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "content-type"}
        if route.request.method == "OPTIONS":
            route.fulfill(status=204, headers={**cors, "access-control-allow-methods": "POST"})
            return
        stage = (route.request.post_data_json.get("auth") or {}).get("type")
        if stage:
            submitted_stages.append(stage)
            route.fulfill(status=403, headers=cors, json={"errcode": "M_FORBIDDEN"})
            return
        route.fulfill(status=401, headers=cors, json={"flows": flows, "session": "test-session"})

    context.route(web + "/config.json", configure)
    context.route("**/_matrix/client/v3/register", registration_response)
    page = context.new_page()
    try:
        page.goto(web + "/register/")
        page.locator('input[name=usernameInput]').fill("registration-smoke")
        page.locator('input[name=passwordInput]').fill("temporary-fixture-password")
        page.locator('input[name=confirmPasswordInput]').fill("temporary-fixture-password")
        submit = page.locator("form").get_by_role("button", name="Create account", exact=True)
        if requires_captcha:
            submit.click()
            expect(page.get_by_text("Your server didn’t send what reCAPTCHA needs. Try again later.")).to_be_visible()
            assert submitted_stages == []
        else:
            with page.expect_request(lambda request: request.post_data_json is not None
                                     and "/register" in request.url
                                     and (request.post_data_json.get("auth") or {}).get("type") == "m.login.dummy"):
                submit.click()
            expect(page.get_by_text("Your server didn’t send what reCAPTCHA needs. Try again later.")).to_have_count(0)
    finally:
        context.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("MATRIX_TEST_CHROMIUM"))
    # English labels: the client follows the device language (pt-BR included).
    manual = browser.new_context(color_scheme="light", locale="en-US")
    manual_page = manual.new_page()
    auth_requests = []
    manual_page.on("request", lambda request: auth_requests.append(request.url))
    manual_page.goto(web + "/")
    # The sign-in pages use one brand theme, so there is no light/dark logo to swap anymore.
    expect(manual_page.get_by_text("rimpo", exact=True)).to_be_visible()
    expect(manual_page.get_by_role("heading", name="Sign in", exact=True)).to_be_visible()
    field = manual_page.get_by_label("Server address", exact=True)
    expect(field).to_have_value("")
    expect(manual_page.get_by_text("Your account lives on a server. Enter its address.", exact=True)).to_be_visible()
    assert not any("/_matrix/" in url or "matrix.org" in url for url in auth_requests)
    field.fill(hs)
    manual_page.get_by_role("button", name="Continue", exact=True).click()
    manual_page.get_by_role("button", name="Sign in", exact=True).click()
    expect(manual_page.locator("form").get_by_role("button", name="Sign in", exact=True)).to_be_visible()
    assert not any("/register" in url for url in auth_requests)
    manual.close()
    exercise_registration_policy(browser, requires_captcha=False)
    exercise_registration_policy(browser, requires_captcha=True)

    clients = []
    directory = []
    def configure_agents(route):
        original = route.fetch()
        route.fulfill(response=original, json={
            **original.json(), "agents": directory, "homeserverList": [hs],
            "allowCustomHomeservers": False, "allowRegistration": False,
        })
    for user, password, viewport in test_users:
        context = browser.new_context(viewport=viewport, locale="en-US")
        context.route(web + '/config.json', configure_agents)
        page = context.new_page()
        page.on('pageerror', lambda error: print('page error:', error, flush=True))
        auth_requests = []
        page.on("request", lambda request: auth_requests.append(request.url))
        page.goto(web + "/register/" + quote("unconfigured.invalid", safe="") + "/")
        phone = viewport["width"] <= 750
        # Every width shows the server's sign-in choices first, without a server field.
        # The server block names the server, then its base URL (here the same address).
        expect(page.get_by_text(SERVER_LABEL, exact=True).first).to_be_visible()
        expect(page.get_by_label("Server address", exact=True)).to_have_count(0)
        expect(page.get_by_role("button", name="Create account", exact=True)).to_have_count(0)
        if phone:
            # Phones show it in the dark bottom sheet.
            expect(page.get_by_test_id("phone-auth-sheet")).to_be_visible()
        expect(page.get_by_role("link", name="Register")).to_have_count(0)
        assert not any("unconfigured.invalid" in url and "/_matrix/" in url for url in auth_requests)
        assert not any("/_matrix/client/v3/register" in url for url in auth_requests)
        page.get_by_role("button", name="Sign in", exact=True).click()
        page.locator('input[name=usernameInput]').fill(user, timeout=30000)
        page.locator('input[name=passwordInput]').fill(password)
        with page.expect_response(lambda response: response.url == hs + '/_matrix/client/v3/login' and response.request.method == 'POST') as result:
            page.locator('form').get_by_role('button', name='Sign in', exact=True).click()
        login = result.value.json()
        assert login['user_id'].startswith('@' + user + ':')
        page.wait_for_url('**/home/', timeout=60000)
        if viewport["width"] <= 750 and has_secure_messaging(login):
            skip_phone_verification(page)
        if viewport["width"] > 1124:
            nav = page.get_by_role("navigation", name="Workspace navigation")
            # The petrol is the one behind the bar, which also shows at the corners of the panel.
            expect(nav.locator("xpath=../..")).to_have_css("background-color", "rgb(24, 44, 56)")
        page.wait_for_function('navigator.serviceWorker.controller !== null', timeout=30000)
        assert page.locator('input[name=passwordInput]').count() == 0
        manifest = page.request.get(web + "/manifest.json")
        assert manifest.ok and manifest.json()["name"] == "rimpo"
        for icon in manifest.json()["icons"]:
            assert page.request.get(web + "/" + icon["src"]).headers["content-type"] == "image/png"
        print(f'Login, sync navigation and service worker: {user}', flush=True)
        clients.append((page, login))
    (alice, alice_auth), (bob, bob_auth) = clients
    space_name = f"Operations {stamp}"
    space_id = api(
        "/createRoom", alice_auth["access_token"],
        {
            "name": space_name,
            "preset": "private_chat",
            "creation_content": {"type": "m.space"},
            "invite": [bob_auth["user_id"]],
        },
    )["room_id"]
    api("/join/" + quote(space_id, safe=""), bob_auth["access_token"], {})
    channel_name = f"Channel {stamp}"
    channel_id = api(
        "/createRoom", alice_auth["access_token"],
        {"name": channel_name, "preset": "private_chat", "invite": [bob_auth["user_id"]]},
    )["room_id"]
    api("/join/" + quote(channel_id, safe=""), bob_auth["access_token"], {})
    server_name = alice_auth["user_id"].split(":", 1)[1]
    api(
        f"/rooms/{quote(space_id, safe='')}/state/m.space.child/{quote(channel_id, safe='')}",
        alice_auth["access_token"], {"via": [server_name]}, method="PUT",
    )
    for page, _ in clients:
        if page.viewport_size["width"] > 750:
            # Rooms lists the space's rooms under its name, each section folding on its own.
            # (The rail has a button of the same name; only the section folds.)
            open_section = page.get_by_role("button", name=space_name, exact=True, expanded=True)
            closed_section = page.get_by_role("button", name=space_name, exact=True, expanded=False)
            # The start page beside the list links to the room too, so look in the list's rows.
            row = page.locator("[data-index]").get_by_role("link", name=channel_name, exact=False)
            # The list renders only what is in view: scroll to it on a server with many spaces.
            expect(page.get_by_role("button", name=space_name, exact=True).first).to_be_attached(
                timeout=30000)
            page.mouse.move(200, 400)
            for _ in range(40):
                if open_section.count():
                    break
                page.mouse.wheel(0, 300)
                page.wait_for_timeout(250)
            open_section.scroll_into_view_if_needed()
            expect(open_section).to_be_visible()
            expect(row).to_be_visible()
            open_section.click()
            expect(row).to_have_count(0)
            closed_section.click()
            expect(row).to_be_visible()
            expect(page.get_by_role("link", name="Saved", exact=True)).to_have_attribute(
                "href", re.compile("/saved/$"))
            page.get_by_role("link", name="Spaces", exact=True).click()
        else:
            # The phone reaches spaces through the space switcher in the top app bar.
            choose_phone_entry(page, space_name)
            expect(page.get_by_role("button", name=channel_name, exact=False)).to_be_visible()
            page.get_by_role("banner").get_by_role("button", name=re.compile("switch space")).click()
            page.get_by_role("dialog", name="Your spaces").get_by_role(
                "button", name="Join or create a space", exact=True).click()
        heading = page.get_by_role("heading", name="Spaces", exact=True)
        expect(heading).to_be_visible()
        if page.viewport_size["width"] > 750:
            # The page has its own light surface: without one, petrol shows behind dark text.
            surface = heading.evaluate("""(el) => {
              let node = el;
              const clear = (n) => getComputedStyle(n).backgroundColor === 'rgba(0, 0, 0, 0)';
              while (node.parentElement && clear(node)) node = node.parentElement;
              return getComputedStyle(node).backgroundColor;
            }""")
            assert surface == "rgb(255, 255, 255)", surface
        # Desktop lists spaces as links; the phone's native Spaces screen as rows (buttons)
        # that open the space's lobby.
        row_role = "link" if page.viewport_size["width"] > 750 else "button"
        space_row = page.get_by_role(row_role, name=space_name, exact=False)
        expect(space_row).to_contain_text("Private")
        expect(space_row).to_contain_text("2 members")
        space_row.click()
        expect(page.get_by_text(channel_name, exact=True).first).to_be_visible()
    print("Spaces directory and workspace navigation verified at both widths.", flush=True)
    for encrypted in (False, True):
        name = f'Foundation {stamp} ' + ('E2EE' if encrypted else 'plain')
        settings = {'name': name, 'preset': 'private_chat', 'invite': [bob_auth['user_id']]}
        if encrypted:
            settings['initial_state'] = [{'type': 'm.room.encryption', 'state_key': '', 'content': {'algorithm': 'm.megolm.v1.aes-sha2'}}]
        room = api('/createRoom', alice_auth['access_token'], settings)['room_id']
        api('/join/' + quote(room, safe=''), bob_auth['access_token'], {})
        if not directory:
            directory.append({"matrixUserId": bob_auth["user_id"], "name": "Notes agent", "provider": agent_provider, "roomIds": []})
        directory[0]["roomIds"].append(room)
        route = web + '/home/' + quote(room, safe='') + '/'
        for page in (alice, bob):
            page.goto(route)
            page.locator('[contenteditable=true]').wait_for(timeout=60000)
        for sender, receiver, author in [(alice, bob, 'alice'), (bob, alice, 'bob')]:
            message = f'{name} from {author}'
            editor = sender.locator('[contenteditable=true]')
            editor.fill(message)
            editor.press('Enter')
            receiver.get_by_text(message, exact=True).wait_for(timeout=45000)
        bob.reload()
        bob.get_by_text(f'{name} from alice', exact=True).wait_for(timeout=45000)
        if encrypted:
            expect(alice.get_by_role("button", name="Ask an agent")).to_have_count(0)
            events = api('/rooms/' + quote(room, safe='') + '/messages?dir=b&limit=10', alice_auth['access_token'])['chunk']
            assert sum(event['type'] == 'm.room.encrypted' for event in events) >= 2
            assert not any(event['type'] == 'm.room.message' for event in events)
        else:
            bob.goto(web + "/home/")
            choose_phone_entry(bob, "Other rooms")
            bob.get_by_role("button", name=name, exact=False).click()
            room_path = "/rooms/" + quote(room, safe="")
            api(
                f"{room_path}/send/m.room.message/{stamp}-html",
                alice_auth["access_token"],
                {
                    "msgtype": "m.text",
                    "body": "Plain fallback for formatted report",
                    "format": "org.matrix.custom.html",
                    "formatted_body": (
                        "<p><strong>Formatted report</strong></p>"
                        "<table><tbody><tr><th>Metric</th><td>Ready</td></tr></tbody></table>"
                        "<pre><code class='language-js'>const ready = true;</code></pre>"
                        "<iframe src='https://example.invalid'></iframe>"
                        "<script>unsafeMatrixScript()</script>"
                    ),
                },
                method="PUT",
            )
            expect(bob.locator("strong").get_by_text("Formatted report")).to_be_visible()
            expect(bob.get_by_role("table").get_by_role("cell", name="Ready")).to_be_visible()
            expect(bob.locator("code").filter(has_text="const ready = true;")).to_be_visible()
            expect(bob.locator('iframe[src="https://example.invalid"]')).to_have_count(0)
            expect(bob.get_by_text("unsafeMatrixScript()", exact=True)).to_have_count(0)
            alice.set_viewport_size({"width": 390, "height": 844})
            exercise_agent_request(alice, room, alice_auth, bob_auth)
            alice.set_viewport_size(test_users[0][2])
        print(f'Bidirectional message exchange and reload: {name}', flush=True)
    # The phone leaves the room with its Back button, opens Settings from its avatar and signs
    # out there, all through the UI.
    profile = bob.get_by_role("banner").get_by_role("button", name="Profile and settings", exact=True)
    for _ in range(5):
        if profile.count():
            break
        bob.get_by_role("banner").get_by_role("button", name="Back", exact=True).click()
        bob.wait_for_timeout(600)
    profile.click()
    bob.wait_for_url("**/settings/")
    expect(bob.get_by_text(bob_auth["user_id"], exact=True)).to_be_visible()
    bob.get_by_role("button", name=re.compile("^Sign out")).click()
    bob.get_by_role("dialog", name="Sign out?").get_by_role("button", name="Sign out", exact=True).click()
    bob.wait_for_url("**/login/**", timeout=60000)
    expect(bob.get_by_role("button", name="Sign in", exact=True).or_(
        bob.locator("input[name=usernameInput]"))).to_be_visible(timeout=30000)
    print("Phone settings reached from the avatar; signed out through the UI.", flush=True)
    browser.close()
