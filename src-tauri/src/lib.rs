// SPDX-License-Identifier: AGPL-3.0-only

mod session;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().invoke_handler(tauri::generate_handler![
        session::load_session,
        session::save_session,
        session::clear_session
    ]);
    #[cfg(target_os = "android")]
    let builder = builder.plugin(session::android::init());
    builder
        .run(tauri::generate_context!())
        .expect("failed to start rimpo");
}
