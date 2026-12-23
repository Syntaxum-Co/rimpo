# Notifications on Android

rimpo receives messages on Android without Firebase or any other push provider. The app keeps its own connection to the homeserver.

## Why the page isn't enough

Android's browser engine stops a page some minutes after it leaves the screen, and Android can freeze the whole app within seconds. Swiping the app away ends its process. A small native service therefore listens while the app is not on screen.

## How it works

| State of the app             | Who shows notifications                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------- |
| On screen                    | The page                                                                               |
| Behind other apps            | The service. For an encrypted message it lets the page run for a moment, to decrypt it |
| Swiped away, phone restarted | The service. Encrypted messages say "New message"                                      |
| Force-stopped                | Nobody, until the app is opened                                                        |

- `SyncService` runs in a process of its own (`:sync`), as a foreground service of the type `remoteMessaging`. Android requires a visible notice for that; ours is silent.
- `MatrixListener` waits with simplified sliding sync (MSC4186) and asks for receipts only. When something happens it reads `/notifications`, where the homeserver has already applied the push rules. Notices from agents, which push rules leave out, follow the same rule as in `notifyDecision.ts`. A homeserver without sliding sync is asked every 3 minutes.
- `Notifier` draws everything, for the page and the service. What a room's notification holds is kept in the notification. An event is shown by whichever hears of it first; the page may later replace its text without a sound.
- `SyncWatchdog` runs about every 15 minutes, and `SyncStarter` after a restart or an update, to bring the service back.

## Rules that must hold

- **Never call `/sync` from native code.** It shares the page's device, and that request deletes the encryption keys that wait for the device. `MatrixListenerTest.leavesThePagesEncryptionKeysAlone` checks it.
- The service reads the access token from `SessionVault` and keeps it in memory. It is never logged, put in an intent or sent to another host; redirects are not followed.
- `BackgroundStore` holds choices, words and event IDs, never message text.

## Limits

- Timing is not guaranteed. Battery saving and some makers' own managers can delay or end the service. The app asks once to be left out of battery saving, and Settings → Notifications shows how it stands.
- In an encrypted room set to mentions only, a mention is noticed only when the page can run: the homeserver can't read it.
- Reminders still depend on the page, so one can come late while the app is closed.
- A reply typed in a notification is sent by the page, which encrypts it. Without a page the text is kept for the composer.

## What was exercised

- **Unit tests** (`gradle testDebugUnitTest` in `src-tauri/android-tests`): the listener against a real Synapse.
- **Emulators**, Android 14 and 15 (`gradle connectedDebugAndroidTest`): the service and its notifications with the app out of sight, its process killed, the phone in Doze, messages read elsewhere, and a refused token. The page is not part of these.
- **Browser** (`android_background` in `tests/phone_smoke.py`): the page's side, with a simulated activity.
- **Not yet, only a real phone shows it:** the page woken to decrypt, swiping away, a restart, makers' battery managers and the battery used.
