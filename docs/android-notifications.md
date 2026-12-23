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

Reminders ring in all of these but the last, also when "In the background" is off.

- `SyncService` runs in a process of its own (`:sync`), as a foreground service of the type `remoteMessaging`. Android requires a visible notice for that; ours is silent.
- `MatrixListener` waits with simplified sliding sync (MSC4186) and asks for receipts and the account's own data, where the reminders are. When something happens it reads `/notifications`, where the homeserver has already applied the push rules. Notices from agents, which push rules leave out, follow the same rule as in `notifyDecision.ts`. A homeserver without sliding sync is asked every 3 minutes.
- `Notifier` draws everything, for the page and the service. What a room's notification holds is kept in the notification. An event is shown by whichever hears of it first; the page may later replace its text without a sound.
- `ReminderAlarm` keeps the reminders the page gave it and sets an alarm of the system for the next one, 3 seconds after it is due so that a running page goes first. It first asks the homeserver whether the reminder still stands; without a connection it rings anyway. Reminders set on another device arrive through the service, or with the next alarm. Notifications switched off in rimpo clear the list.
- `SyncWatchdog` runs about every 15 minutes, and `SyncStarter` after a restart or an update, to bring the service back.

## Rules that must hold

- **Never call `/sync` from native code.** It shares the page's device, and that request deletes the encryption keys that wait for the device. `MatrixListenerTest.leavesThePagesEncryptionKeysAlone` checks it.
- The service reads the access token from `SessionVault` and keeps it in memory. It is never logged, put in an intent or sent to another host; redirects are not followed.
- `BackgroundStore` holds choices, words, event IDs and the reminders with the names of their room and sender, never message text.

## Limits

- Timing is not guaranteed. Battery saving and some makers' own managers can delay or end the service. The app asks once to be left out of battery saving, and Settings → Notifications shows how it stands.
- In an encrypted room set to mentions only, a mention is noticed only when the page can run: the homeserver can't read it.
- A reminder is on time only while the app is left out of battery saving, because Android then allows it exact alarms. Otherwise it can come some minutes late. One set on another device can't ring if the service is off and the app hasn't been opened since.
- Tapping a reminder opens its room, not the message.
- A reply typed in a notification is sent by the page, which encrypts it. Without a page the text is kept for the composer.

## What was exercised

- **Unit tests** (`gradle testDebugUnitTest` in `src-tauri/android-tests`): the listener against a real Synapse.
- **Emulators**, Android 14 and 15 (`gradle connectedDebugAndroidTest`): the service and its notifications with the app out of sight, its process killed, the phone in Doze, messages read elsewhere, a refused token, and reminders: with the service stopped and the phone in Doze, set on another device, and removed there. The page is not part of these.
- **Browser** (`android_background` in `tests/phone_smoke.py`): the page's side, with a simulated activity.
- **Not yet, only a real phone shows it:** the page woken to decrypt, swiping away, a restart, makers' battery managers and the battery used.
