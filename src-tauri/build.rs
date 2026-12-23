fn main() {
    // Declaring the commands puts them behind the ACL: only a capability that names them
    // (in capabilities/) can call them, and any other command is refused.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "load_session",
            "save_session",
            "clear_session",
            "notification_permission",
            "show_notification",
            "close_notification",
            "show_window",
            "keep_running",
            "window_ready",
            "set_badge",
            "save_file",
            "set_menu",
        ]),
    ))
    .expect("failed to run the Tauri build script");
}
