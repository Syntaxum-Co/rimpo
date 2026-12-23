// SPDX-License-Identifier: AGPL-3.0-only

//! Notifications where the system's web view has none: Linux and macOS. The page has a stand-in
//! for the web's `Notification` that calls these (src/app/plugins/nativeNotifications.ts).
//!
//! The page may show and close its own notifications, and bring the app's window up. Nothing
//! about them is logged: they carry names of people and rooms.

use serde::Serialize;
use tauri::{Runtime, WebviewWindow};

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "linux")]
use linux as system;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
use macos as system;
#[cfg(not(any(target_os = "linux", target_os = "macos")))]
mod none;
#[cfg(not(any(target_os = "linux", target_os = "macos")))]
use none as system;

/// The names the web uses.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
// No system has all three.
#[allow(dead_code)]
pub enum Permission {
    Granted,
    Denied,
    Default,
}

const MAX_TITLE: usize = 120;
const MAX_BODY: usize = 300;

fn cut(text: &str, max: usize) -> String {
    text.chars().take(max).collect()
}

/// `ask` lets the system put its question to the person, if it still has one.
#[tauri::command]
pub async fn notification_permission(ask: bool) -> Permission {
    system::permission(ask).await
}

/// Answers once the notification is gone: whether the person clicked it. `key` is the page's own
/// name for it; showing the same one again replaces it.
#[tauri::command]
pub async fn show_notification(key: u32, title: String, body: String) -> Result<bool, ()> {
    system::show(key, cut(&title, MAX_TITLE), cut(&body, MAX_BODY)).await
}

#[tauri::command]
pub async fn close_notification(key: u32) {
    system::close(key).await
}

/// The page can't raise its own window, which a clicked notification has to do.
#[tauri::command]
pub async fn show_window<R: Runtime>(window: WebviewWindow<R>) {
    #[cfg(desktop)]
    {
        // Each may be refused by the window manager; the others are still worth trying.
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
    #[cfg(mobile)]
    let _ = window;
}

#[cfg(test)]
mod tests {
    use super::cut;

    #[test]
    fn cuts_between_letters() {
        assert_eq!(cut("ação", 3), "açã");
        assert_eq!(cut("ok", 3), "ok");
    }
}
