# Notifications on the desktop

The page decides what to notify of and uses the web's `Notification`. What shows it depends on the system.

| System      | Shown by                                                                                |
| ----------- | --------------------------------------------------------------------------------------- |
| Browser     | The browser                                                                             |
| Windows app | WebView2, which has the web's notifications                                             |
| Linux app   | The desktop's notification service, over D-Bus (`src-tauri/src/notifications/linux.rs`) |
| macOS app   | Notification Center (`src-tauri/src/notifications/macos.rs`)                            |

- On Linux and macOS `src/app/plugins/nativeNotifications.ts` puts a stand-in in place of `window.Notification`, so nothing else in the page needs to know.
- A room has one notification, about its newest message. A click brings the window up and opens that message. It goes away once the room is read, here or on another device.
- Message text is not shown: the notification says who wrote and where. The native code logs nothing about it.
- On Linux there is no permission to ask for. Without a notification service, Settings says notifications are blocked.
- macOS asks the person once. It does so only for a signed app, so the bundle is signed ad hoc, without an Apple certificate.
- Notifications need the app to be open. Closing the window ends it.

## What was exercised

- **Linux:** the built app under Xvfb against a local Synapse, with a stand-in for the notification service: showing, replacing, clicking, reading elsewhere and a reminder. Showing and clicking also with dunst. Not yet on GNOME or KDE.
- **Browser:** a reminder and the click on a message's notification (`reminders` in `tests/phone_smoke.py`), with `Notification` simulated.
- **macOS:** the code was only type-checked. Asking, showing and clicking need a real Mac.
- **Windows:** unchanged except for what a click opens; not run.
