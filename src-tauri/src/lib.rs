// SPDX-License-Identifier: AGPL-3.0-only

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("failed to start Syntaxum");
}
