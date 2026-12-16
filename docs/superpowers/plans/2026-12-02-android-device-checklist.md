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
| `npm test` (Vitest)                        | Pass, 362 tests                                           |
| `npm run build` + `check-phone-bundle.mjs` | Pass; phone `/home/` loads 2880.9 KiB, 31.4% under budget |
| Android APK (`tauri android build`)        | Not built here (no Android SDK); built by CI on push      |

## Integration tests (2026-12-16)

Environment: Synapse 1.166.0 from PyPI with `scripts/start-ci-synapse.sh`, the production build
served by `vite preview` on port 3000, headless Chromium through Playwright 1.65.2 for Python.

| Check                                                   | Result                                                                                                    |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `tests/matrix_smoke.py`                                 | Pass (login, sync, plain and E2EE messaging, phone sign out)                                              |
| `tests/phone_smoke.py`, all 17 scenarios                | Pass                                                                                                      |
| `back_navigation` scenario (Review Focus 4)             | Pass: sheet, then room, then leaves the app from Chats                                                    |
| Desktop 1440 × 900 and tablet 1000 × 800 against `main` | Same layout on `/home/`, `/inbox/` and `/explore/`; only the randomly highlighted background tiles differ |

`direct_and_people` skipped its new-DM-with-a-third-user step because `MATRIX_TEST_USER_3` was
not set, as in CI.

Matrix flows exercised: password login, `/sync`, room and DM creation, invites and joins,
plain and encrypted messages, threads, cross-signing setup and the verification prompt,
authenticated media without a service worker, and sign out.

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
