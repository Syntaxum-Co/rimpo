// SPDX-License-Identifier: AGPL-3.0-only

mod notifications;
mod session;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        // Links to other sites open in the person's browser, never in the app's own window.
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            session::load_session,
            session::save_session,
            session::clear_session,
            notifications::notification_permission,
            notifications::show_notification,
            notifications::close_notification,
            notifications::show_window
        ]);
    #[cfg(target_os = "android")]
    let builder = builder.plugin(session::android::init());
    builder
        .run(tauri::generate_context!())
        .expect("failed to start rimpo");
}
