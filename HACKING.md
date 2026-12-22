# Developing Cinny

> [!TIP]
> We recommend using a version manager as versions change very quickly.
> You will likely need to switch between multiple Node.js versions based
> on the needs of different projects you're working on. [NVM-windows]
> on Windows and [nvm] on Linux/macOS are pretty good choices. Recommended
> nodejs version is Krypton LTS (v24.13.1).

[nvm-windows]: https://github.com/coreybutler/nvm-windows#installation--upgrades
[nvm]: https://github.com/nvm-sh/nvm

Execute the following commands to start a development server:

```sh
npm ci # Installs all dependencies
npm start # Serve a development version
```

To build the app:

```sh
npm run build # Compiles the app into the dist/ directory
```

To commit changes:

```sh
npm run commit
```

## Running with Docker

This repository includes a Dockerfile, which builds the application from
source and serves it with Nginx on port 80. To use this locally, you can
build the container like so:

```
docker build -t cinny:latest .
```

You can then run the container you've built with a command similar to this:

```
docker run -p 8080:80 cinny:latest
```

This will forward your `localhost` port 8080 to the container's port 80.
You can visit the app in your browser by navigating to `http://localhost:8080`.

## Phone UI smoke test

`tests/phone_smoke.py` drives the phone layout (390 x 844) with Playwright against a real
homeserver. CI runs it right after `tests/matrix_smoke.py`, with the same environment. To run
it locally:

1. Start Synapse on `127.0.0.1:8008` with the `matrixdotorg/synapse` image (generate a config
   with `server_name` `localhost` first, as its README describes) and register two users:

   ```sh
   docker exec <synapse-container> register_new_matrix_user -c /data/homeserver.yaml \
     --no-admin -u alice -p <password-1> http://localhost:8008
   docker exec <synapse-container> register_new_matrix_user -c /data/homeserver.yaml \
     --no-admin -u bob -p <password-2> http://localhost:8008
   ```

2. Serve the client: build the web image and run it on port 3000
   (`docker run -p 127.0.0.1:3000:80 <image>`), or run `npm start` and point the test at the
   dev server (`MATRIX_TEST_CLIENT=http://127.0.0.1:1420`).

3. Run the scenarios:

   ```sh
   export MATRIX_TEST_HOMESERVER=http://127.0.0.1:8008
   export MATRIX_TEST_USER_1=alice MATRIX_TEST_PASSWORD_1=<password-1>
   export MATRIX_TEST_USER_2=bob MATRIX_TEST_PASSWORD_2=<password-2>
   python -m pip install playwright==1.65.2 && python -m playwright install chromium
   python tests/phone_smoke.py
   ```

   `MATRIX_TEST_CLIENT` defaults to `http://127.0.0.1:3000`. Where Playwright's bundled
   Chromium does not start, use an installed browser instead, for example
   `MATRIX_TEST_BROWSER_CHANNEL=msedge` or `chrome`.

Scenarios live in the `SCENARIOS` list and run in order; each one signs in through `login()`.
`PHONE_SMOKE_ONLY=<scenario>` runs a single one, and `PHONE_SMOKE_SHOTS=<directory>` saves the
screenshots some scenarios take.

`verify_prompt` turns on secure messaging (cross-signing) for the second user from the desktop
settings, and resets it on later runs so it knows the recovery key. From then on every new
phone session of that user opens on "Protect this device"; `tests/matrix_smoke.py` checks the
account's keys and skips the prompt when it appears.

## Security smoke test

`tests/security_smoke.py` checks encryption and media access with the same setup and environment
as the phone test. CI runs it after
the voice test. It also needs `signedjson`, which comes with Synapse
(`python -m pip install signedjson` when Synapse runs in Docker). Scenarios:

- `emoji_verification`: two sessions of one user compare emoji. Both must show the same emoji
  and end up verified, the cross-signing signatures the server returns are checked with the
  keys, and the new session can read older messages.
- `verification_refused`: mismatched emoji and a withdrawn request leave the session unverified.
- `backup_recovery`: with no other session online, a wrong recovery key is rejected and the
  right one decrypts older messages, on desktop and phone.
- `media_service_worker` and `media_without_worker`: images in plain and encrypted rooms, with
  the access token added by the service worker or by the page. The client talks to Synapse
  through a local proxy that records every request, and a second local server stands in for
  another host, which must never receive the token.

`SECURITY_SMOKE_ONLY=<scenario>` runs a single one. `MATRIX_TEST_CHROMIUM=<path>` picks the
browser executable. The test signs the second user out of every other session and resets that
user's cross-signing, so use disposable accounts.

## Voice message smoke test

`tests/voice_smoke.py` records voice messages with Chromium's fake microphone (a beep every
second) on desktop and phone, and plays them as the other person: a plain and an encrypted room,
pause and listen back, a reply, the phone's hold, slide and tap gestures, a denied microphone, and
an upload that fails, is stopped and is tried again. It also checks that every way out lets go of
the microphone. CI runs it after `tests/phone_smoke.py`; the environment, `PHONE_SMOKE_ONLY` and
`PHONE_SMOKE_SHOTS` are the same:

```sh
python tests/voice_smoke.py
```

It cannot stand in for real devices. Check these by hand: the Android app (permission prompt,
going to the background while recording), the macOS app (permission prompt, playback) and the
Windows app.

### Voice message format and other clients

Messages are `m.audio` with `org.matrix.msc3245.voice` and `org.matrix.msc1767.audio` (length and
waveform), as Element sends them. The code is in `src/app/features/voice-message`.

- Firefox records Ogg/Opus. Chromium (also the Android and Windows apps) records WebM/Opus, which
  `oggOpus.ts` rewraps as Ogg/Opus without encoding it again. Safari and the macOS app record what
  the system offers, usually MP4/AAC.
- Ogg/Opus is what Element's clients send, so they are expected to play it. This was checked by
  decoding rimpo's files with FFmpeg, not in Element itself.
- Safari and the macOS app play Ogg/Opus from version 18.4 on. Older ones show an error and offer
  the file as a download.
- The Linux app's WebKitGTK view does not give pages the microphone, so recording there says it is
  not supported. Playing depends on the GStreamer plugins installed. Browsers on Linux are fine.
- A signed macOS build with the hardened runtime also needs the
  `com.apple.security.device.audio-input` entitlement; today's builds are not signed that way.

## Removing someone from a space and its rooms

Matrix has no such operation: a space only lists rooms, and someone removed from it stays in every
room. `src/app/features/offboarding` sends one request per place, from a member's profile opened in
a space (desktop) or in a room of one (desktop and phone):

- `readPlaces.ts` asks the server for the person's membership in each room, because the client's
  own copy lacks the members of rooms that were not opened. `plan.ts` decides what to offer, the
  order and who could come back; `run.ts` sends the requests. The last two are pure and unit tested.
- Order: a place whose members can enter another goes first, so the space precedes its rooms.
- A rate limit is waited out for as long as the server asks, up to two minutes; past that it is a
  failure with Try again. After any other error the server is asked whether the person is out.
- Closing stops before the next request and shows what was done. Reloading the page stops it too;
  opening it again lists only the places the person is still in.

Rooms replaced by an upgrade and no longer listed in the space are not covered.

`tests/offboarding_smoke.py` checks it against a real homeserver, with the same environment as the
phone test above. Each scenario makes its own space. `OFFBOARDING_SMOKE_ONLY=<scenario>` runs one,
`OFFBOARDING_SMOKE_SHOTS=<directory>` saves screenshots, and `MATRIX_TEST_CHROMIUM` names a
browser binary. Its refusals and rate limits are simulated in the browser. CI runs it after the others.

## Phone call smoke test

`tests/phone_call_smoke.py` puts two phones in one call: a group call (banner, Join, mute,
minimize to the bar, video stage, Leave) and a direct video call (the ringing screen, Accept).
CI does not run it: it needs a call stack.

- **Synapse** whose server name is reachable over HTTPS, because lk-jwt-service checks each
  user's OpenID token at `https://<server_name>/_matrix/federation/v1/openid/userinfo`. A
  self-signed certificate is enough locally. Use one TLS listener on port 8448 with the
  `client`, `federation` and `openid` resources, `server_name: localhost:8448`, and:

  ```yaml
  public_baseurl: https://localhost:8448/
  serve_client_wellknown: true
  extra_well_known_client_content:
    org.matrix.msc4143.rtc_foci:
      - type: livekit
        livekit_service_url: http://127.0.0.1:8080
  max_event_delay_duration: 24h
  experimental_features:
    msc3266_enabled: true
    msc4222_enabled: true
    msc4354_enabled: true
  ```

- **LiveKit**: `livekit-server --dev --bind 127.0.0.1 --node-ip 127.0.0.1` (key `devkey`, secret
  `secret`).
- **lk-jwt-service** on port 8080 with `LIVEKIT_URL=ws://127.0.0.1:7880`, `LIVEKIT_KEY=devkey`,
  `LIVEKIT_SECRET=secret`, `LIVEKIT_FULL_ACCESS_HOMESERVERS='*'` and, for the self-signed
  certificate only, `LIVEKIT_INSECURE_SKIP_VERIFY_TLS=YES_I_KNOW_WHAT_I_AM_DOING`.

Register two users on that server, serve the client as above, and run:

```sh
export MATRIX_TEST_HOMESERVER=https://localhost:8448 SSL_CERT_FILE=<path-to-tls.crt>
export MATRIX_TEST_USER_1=<user-1> MATRIX_TEST_PASSWORD_1=<password-1>
export MATRIX_TEST_USER_2=<user-2> MATRIX_TEST_PASSWORD_2=<password-2>
python tests/phone_call_smoke.py
```

The browser uses Chromium's fake camera and microphone and ignores the certificate.
`PHONE_SMOKE_ONLY=group_call` (or `direct_call`) and `PHONE_SMOKE_SHOTS` work as above.

## Code formatting

We use [ESLint](https://eslint.org/) for clean and stylistically
consistent code syntax, so make sure your pull request follow it.

## Helpful links

- [BEM methodology](http://getbem.com/introduction/)
- [Atomic design](https://bradfrost.com/blog/post/atomic-web-design/)
- [Matrix JavaScript SDK documentation](https://matrix-org.github.io/matrix-js-sdk/index.html)
