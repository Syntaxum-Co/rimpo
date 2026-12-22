fn main() {
    // Declaring the commands puts them behind the ACL: only a capability that names them
    // (capabilities/session.json) can call them, and any other command is refused.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "load_session",
            "save_session",
            "clear_session",
        ]),
    ))
    .expect("failed to run the Tauri build script");
}
