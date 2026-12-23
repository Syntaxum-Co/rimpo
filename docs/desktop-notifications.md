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

## After the window is closed

Closing the window leaves rimpo running, so messages and reminders still arrive. **Settings → Notifications → Running after closing the window** turns that off. The page chooses and sends the words; `src-tauri/src/running.rs` does it.

| System  | Where rimpo is            | Back                          | Quit               |
| ------- | ------------------------- | ----------------------------- | ------------------ |
| Windows | An icon near the clock    | Click it, or open rimpo again | The icon's menu    |
| Linux   | An icon near the clock    | Its menu, or open rimpo again | The icon's menu    |
| macOS   | The Dock, like other apps | Click it in the Dock          | The menu, or Cmd+Q |

- The icon has a dot while something is unread. The first time, a notification says where rimpo went.
- GNOME has no place for such icons without an extension. Closing the window quits there, and Settings says so.
- During a call the window is minimized instead: nobody should be heard through an app they believe is closed.
- On the sign-in screen closing quits.
- Only one rimpo runs at a time. A second one would share the store of encryption keys, so starting it shows the first one's window.
- A hidden page's timers are slowed down, so a reminder can come up to a minute late.

## What was exercised

- **Linux:** the built app under Xvfb against a local Synapse, with a stand-in for the notification service: showing, replacing, clicking, reading elsewhere and a reminder. Showing and clicking also with dunst. Closing the window, a message and a click while it is closed, the icon's menu, a second start, quitting, and a desktop without a place for the icon, with a stand-in for the panel. Not yet on GNOME or KDE.
- **Browser:** a reminder and the click on a message's notification (`reminders` in `tests/phone_smoke.py`), with `Notification` simulated; the switch for a closed window (`closed_window`), with the app's commands simulated.
- **macOS:** the code was compiled, not run. Asking, showing, clicking and the Dock need a real Mac.
- **Windows:** compiled, not run.
