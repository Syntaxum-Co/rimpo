// SPDX-License-Identifier: AGPL-3.0-only

use tauri::{webview::PageLoadEvent, Manager};

mod notifications;
mod running;
mod session;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // First of all: two running at once would share one store of encryption keys.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        running::show(app)
    }));
    let builder = builder
        .manage(running::Running::default())
        .on_window_event(running::window_event)
        .on_page_load(|webview, load| {
            if load.event() == PageLoadEvent::Started {
                running::page_started(webview.app_handle());
            }
        })
        // Links to other sites open in the person's browser, never in the app's own window.
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            session::load_session,
            session::save_session,
            session::clear_session,
            notifications::notification_permission,
            notifications::show_notification,
            notifications::close_notification,
            notifications::show_window,
            running::keep_running
        ]);
    #[cfg(target_os = "android")]
    let builder = builder.plugin(session::android::init());
    builder
        .build(tauri::generate_context!())
        .expect("failed to start rimpo")
        .run(|_app, _event| {
            // The Dock's icon was clicked while the window is closed.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event {
                running::show(_app);
            }
        });
}
