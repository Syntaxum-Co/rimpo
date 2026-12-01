"""Run the compiled client against a disposable Matrix homeserver."""

import json
import os
import urllib.request
import uuid
from urllib.parse import quote
from playwright.sync_api import sync_playwright

hs = os.environ["MATRIX_TEST_HOMESERVER"].rstrip("/")
web = os.environ.get("MATRIX_TEST_CLIENT", "http://127.0.0.1:3000").rstrip("/")
test_users = [
    (os.environ["MATRIX_TEST_USER_1"], os.environ["MATRIX_TEST_PASSWORD_1"], {"width": 1280, "height": 800}),
    (os.environ["MATRIX_TEST_USER_2"], os.environ["MATRIX_TEST_PASSWORD_2"], {"width": 390, "height": 844}),
]
stamp = uuid.uuid4().hex[:8]

def api(path, token=None, payload=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(hs + '/_matrix/client/v3' + path,
        data=json.dumps(payload).encode() if payload is not None else None, headers=headers)
    with urllib.request.urlopen(req) as response:
        return json.load(response)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("MATRIX_TEST_CHROMIUM"))
    clients = []
    for user, password, viewport in test_users:
        context = browser.new_context(viewport=viewport)
        page = context.new_page()
        page.on('pageerror', lambda error: print('page error:', error, flush=True))
        page.goto(web + '/login/' + quote(hs, safe='') + '/')
        page.locator('input[name=usernameInput]').fill(user, timeout=30000)
        page.locator('input[name=passwordInput]').fill(password)
        with page.expect_response(lambda response: response.url == hs + '/_matrix/client/v3/login' and response.request.method == 'POST') as result:
            page.get_by_role('button', name='Login', exact=True).click()
        login = result.value.json()
        assert login['user_id'].startswith('@' + user + ':')
        page.wait_for_url('**/home/', timeout=60000)
        page.wait_for_function('navigator.serviceWorker.controller !== null', timeout=30000)
        assert page.get_by_role('button', name='Login', exact=True).count() == 0
        manifest = page.request.get(web + "/manifest.json")
        assert manifest.ok and manifest.json()["name"] == "Syntaxum"
        for icon in manifest.json()["icons"]:
            assert page.request.get(web + "/" + icon["src"]).headers["content-type"] == "image/png"
        print(f'Login, sync navigation and service worker: {user}', flush=True)
        clients.append((page, login))
    (alice, alice_auth), (bob, bob_auth) = clients
    for encrypted in (False, True):
        name = f'Foundation {stamp} ' + ('E2EE' if encrypted else 'plain')
        settings = {'name': name, 'preset': 'private_chat', 'invite': [bob_auth['user_id']]}
        if encrypted:
            settings['initial_state'] = [{'type': 'm.room.encryption', 'state_key': '', 'content': {'algorithm': 'm.megolm.v1.aes-sha2'}}]
        room = api('/createRoom', alice_auth['access_token'], settings)['room_id']
        api('/join/' + quote(room, safe=''), bob_auth['access_token'], {})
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
            events = api('/rooms/' + quote(room, safe='') + '/messages?dir=b&limit=10', alice_auth['access_token'])['chunk']
            assert sum(event['type'] == 'm.room.encrypted' for event in events) >= 2
            assert not any(event['type'] == 'm.room.message' for event in events)
        print(f'Bidirectional message exchange and reload: {name}', flush=True)
    browser.close()
