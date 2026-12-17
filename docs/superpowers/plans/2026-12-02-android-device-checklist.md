# Android device checklist

Results for Task 16 of the [Android and phone redesign plan](2026-12-02-android-mobile-redesign.md).
Build, integration test and on-device validation are recorded separately, as AGENTS.md asks.
"Agent management in the native apps" stays unchecked in the roadmap until the on-device rows
below pass.

## Build (2026-12-16)

Environment: Linux container, Node 24.13.1 (`.node-version`), `npm ci`.

| Check                                      | Result                                                    |
| ------------------------------------------ | --------------------------------------------------------- |
| `npm run typecheck`                        | Pass                                                      |
| `npm run check:eslint`                     | Pass (0 errors; warnings only)                            |
| `npm test` (Vitest)                        | Pass, 369 tests                                           |
| `npm run build` + `check-phone-bundle.mjs` | Pass; phone `/home/` loads 2882.8 KiB, 31.3% under budget |
| Android APK (`tauri android build`)        | Not built here (no Android SDK); built by CI on push      |

`python3 -m unittest discover -s scripts -p 'test_*.py'` passes (7 tests), including the call
permissions in the Android manifest.

Native app builds (`TAURI_ENV_PLATFORM` set) no longer carry source maps. The web build shrinks
from 65 MB to 39 MB on disk and from 20.5 MB to 14.5 MB zipped, the size of what the APK embeds.
The previous rolling release's `rimpo-android-arm64.apk` was 29.6 MB, nearly all of it the native
library that embeds the web build (27.2 MB). Element Call's background-blur model (11 MB of WASM)
is still shipped.

## Integration tests (2026-12-16)

Environment: Synapse 1.166.0 from PyPI with `scripts/start-ci-synapse.sh`, the production build
served by `vite preview` on port 3000, headless Chromium through Playwright 1.65.2 for Python.

| Check                                                   | Result                                                                                                    |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `tests/matrix_smoke.py`                                 | Pass (login, sync, plain and E2EE messaging, phone sign out)                                              |
| `tests/phone_smoke.py`, all 18 scenarios                | Pass (2026-12-17: the 17 earlier ones in one run, `system_bar_insets` on its own)                         |
| `back_navigation` scenario (Review Focus 4)             | Pass: sheet, then room, then leaves the app from Chats                                                    |
| `agent_actions` scenario (19th)                         | Pass (2026-12-17, on its own; `room_flow` and `agents_tab` re-run after the timeline change)              |
| Agnus bot against this build, E2EE room (integration)   | Pass: the bot's real Matrix code; declaration, encrypted notice with buttons, tap, edit, assistant answer |
| Desktop 1440 × 900 and tablet 1000 × 800 against `main` | Same layout on `/home/`, `/inbox/` and `/explore/`; only the randomly highlighted background tiles differ |

Phone calls, with `tests/phone_call_smoke.py` against a second Synapse 1.166.0 (TLS on
`localhost:8448`, self-signed), livekit-server 1.14.1 in dev mode and lk-jwt-service built from source (crate version 0.6.0), in
headless Chromium with fake camera and microphone:

| Check                                       | Result                                                                                                      |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `group_call`                                | Pass: banner, Join, two people, mute, minimize to the bar and back, video stage over the embed, Leave       |
| `direct_call`                               | Pass: video call from the menu, ringing screen, Accept, video, and the call ending for both                 |
| Group call card                             | Pass when Element Call notifies the room: card at the top, Join opens the call screen                       |
| System bars                                 | Pass: petrol under the call screen, deep green under the minimized bar (light theme)                        |
| Desktop call at 1440 × 900                  | Pass: the call fills the room's view (on `main` it covered the sidebar; fixed in the shared placement hook) |
| Desktop 1440 × 900 and 1000 × 800 home/room | Same as before; no phone call chrome on desktop                                                             |

`thread_flow` failed on this reused homeserver on the commit before the calls too: scrolling up to
the day chip loads older rows and re-renders the timeline. Its checks now retry; it passed twice.

`direct_and_people` skipped its new-DM-with-a-third-user step because `MATRIX_TEST_USER_3` was
not set, as in CI.

Matrix flows exercised: MatrixRTC call membership (`m.call.member` with delayed leave events),
RTC notifications and declines, OpenID tokens for LiveKit, password login, `/sync`, room and DM creation, invites and joins,
plain and encrypted messages, threads, cross-signing setup and the verification prompt,
authenticated media without a service worker, and sign out.

## Owner report from an installed APK (2026-12-16)

Screenshots from the owner's phone (Android 15, gesture navigation, pt-BR, dark), running the
`latest-build` APK from `c43138f`, showed:

- the top app bar about 40 dp too low, on Chats, rooms and Settings: the page added the full
  status bar inset although the WebView already sat below the status bar;
- message headings with an emoji at H2 size, touching the name row;
- table cells broken mid-word;
- a centred outlined "Ir para as mais recentes" pill over the messages;
- "Yesterday", English month names and a 12-hour clock in the Portuguese interface.

Changed in response: `MainActivity` publishes only the part of each bar that covers the WebView
and logs an `Insets:` line to logcat; the top app bar is 56 dp; headings and tables in messages
are sized for the phone; jump to latest is a round button at the bottom end; dates follow the
interface language and the clock defaults to the device locale. Checked in a browser at
390 x 844 with a simulated inset. Still to be confirmed on the phone (row below).

A second report from `64fc885` still showed about 40 dp above the bar. The cause was not the
activity: `#root` keeps Cinny's `padding: env(safe-area-inset-top)`, and recent Android WebViews
report the status bar there under `viewport-fit=cover`, so the page counted it twice (and the
navigation bar twice at the bottom). The phone UI now drops that padding; reproduced and checked
in Chromium with `Emulation.setSafeAreaInsetsOverride` (35 dp top, 16 dp bottom). In the same
round pushed screens took Material 3's small top app bar (64 dp, 22 sp title, tint on scroll,
no divider), and ripples are removed on a timer as well as at the end of their animation: on
the device, rows kept a grey film after a tap.

## On-device validation

Not run yet. Each row needs a physical phone and emulators for Android 10 and 14, with gesture
and 3-button navigation, in light and dark, using the APK that CI builds from this branch.

| Check                                                                    | Result  |
| ------------------------------------------------------------------------ | ------- |
| Status and navigation bar colors per screen                              | Pending |
| Insets with gesture and 3-button navigation (pill nav and FAB placement) | Pending |
| Keyboard open while messages arrive (Review Focus 5)                     | Pending |
| Back through sheets, screens and app exit (Review Focus 4)               | Pending |
| Haptics on long-press and send                                           | Pending |
| No pinch zoom; no text selection on chrome                               | Pending |
| Agents tab against a real Gateway with `gatewayUrl`                      | Pending |
| Splash and no white flash on a cold start (measured)                     | Pending |
| First paint time on a warm start                                         | Pending |
| APK sizes per ABI                                                        | Pending |
| Every row of the [screen audit](2026-12-02-android-screen-audit.md)      | Pending |
| Thread screen                                                            | Pending |
| Emoji sheet with the keyboard open                                       | Pending |
| pt-BR on a device set to Portuguese                                      | Pending |
| Call permissions prompt; voice and video call with a second device       | Pending |
| Call audio through the earpiece, speaker and a headset                   | Pending |
| Minimized call bar under the status bar; call survives screen switches   | Pending |
| Top app bar right under the status bar (`Insets:` line in logcat)        | Pending |
