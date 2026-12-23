// SPDX-License-Identifier: AGPL-3.0-only

//! What makes the desktop window belong to its system: it opens finished, where it was left,
//! with the system's own title bar, menus and "Save as" screen.
//!
//! The page's half is src/app/plugins/desktopApp.ts.

use std::{
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};

use serde::Deserialize;
use tauri::{
    ipc::{InvokeBody, Request},
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu, WINDOW_SUBMENU_ID},
    AppHandle, Manager, Runtime, State, Theme, WebviewWindow,
};
use tauri_plugin_window_state::StateFlags;

const MAIN: &str = "main";
/// The page may be waiting for the system's key store; a window that never opens is worse than
/// one that opens empty.
const LONGEST_WAIT: Duration = Duration::from_secs(4);
const SETTINGS: &str = "settings";

#[derive(Default)]
pub struct Look {
    shown: AtomicBool,
    themed: AtomicBool,
}

/// Remembers size and place. Never whether the window was open: it always opens.
pub fn window_state<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri_plugin_window_state::Builder::new()
        .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
        .build()
}

pub fn setup<R: Runtime>(app: &AppHandle<R>) {
    #[cfg(windows)]
    if let Some(window) = app.get_webview_window(MAIN) {
        title_bar::paint(&window);
    }
    app.on_menu_event(|app, event| {
        if event.id() == SETTINGS {
            crate::running::show(app);
            if let Some(page) = app.get_webview_window(MAIN) {
                let _ = page.eval(
                    "window.dispatchEvent(new Event('rimpo-open-settings', { cancelable: true }))",
                );
            }
        }
    });
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(LONGEST_WAIT);
        first_show(&app);
    });
}

/// Once only: a page that loads again must not bring back a window the person closed.
fn first_show<R: Runtime>(app: &AppHandle<R>) {
    if !app.state::<Look>().shown.swap(true, Ordering::Relaxed) {
        crate::running::show(app);
    }
}

/// The page has its colors on. `dark` is for the system's own menus and dialogs; without it
/// they follow the system.
#[tauri::command]
pub fn window_ready<R: Runtime>(
    app: AppHandle<R>,
    window: WebviewWindow<R>,
    look: State<'_, Look>,
    dark: Option<bool>,
) {
    // On Linux, setting no theme would mean light, whatever the system says.
    if look.themed.swap(dark.is_some(), Ordering::Relaxed) || dark.is_some() {
        let _ = window.set_theme(dark.map(|dark| if dark { Theme::Dark } else { Theme::Light }));
    }
    first_show(&app);
}

/// How many messages ask for the person, on the app's icon.
#[tauri::command]
pub fn set_badge<R: Runtime>(window: WebviewWindow<R>, count: u32) {
    #[cfg(windows)]
    let _ =
        window.set_overlay_icon((count > 0).then_some(tauri::include_image!("icons/badge.png")));
    #[cfg(not(windows))]
    let _ = window.set_badge_count((count > 0).then_some(i64::from(count)));
}

/// Writes only where the person chose on the system's own screen. The answer is false when they
/// cancelled. The name comes in a header because the body is the file itself.
#[tauri::command]
pub async fn save_file<R: Runtime>(
    app: AppHandle<R>,
    window: WebviewWindow<R>,
    request: Request<'_>,
) -> Result<bool, ()> {
    let name = request
        .headers()
        .get("x-file-name")
        .and_then(|name| name.to_str().ok())
        .map(decode)
        .ok_or(())?;
    let content = match request.body() {
        InvokeBody::Raw(bytes) => bytes.clone(),
        // Where the system's web view can't pass bytes.
        InvokeBody::Json(value) => serde_json::from_value(value.clone()).map_err(|_| ())?,
    };

    let (sender, mut receiver) = tauri::async_runtime::channel(1);
    // The system's screens belong to the main thread.
    app.run_on_main_thread(move || {
        let name = file_name(&name);
        let mut dialog = rfd::AsyncFileDialog::new().set_parent(&window);
        // Windows leaves the extension off without a type that names it.
        if let Some(extension) = Path::new(&name).extension().and_then(|kind| kind.to_str()) {
            dialog = dialog.add_filter(extension.to_uppercase(), &[extension]);
        }
        let _ = sender.try_send(dialog.set_file_name(name).save_file());
    })
    .map_err(|_| ())?;
    let Some(chosen) = receiver.recv().await.ok_or(())?.await else {
        return Ok(false);
    };
    let path = chosen.path().to_owned();
    tauri::async_runtime::spawn_blocking(move || std::fs::write(path, content))
        .await
        .map_err(|_| ())?
        .map_err(|_| ())?;
    Ok(true)
}

/// Only a name, never a path.
fn file_name(name: &str) -> String {
    Path::new(&name.replace('\\', "/"))
        .file_name()
        .map_or_else(|| "file".into(), |name| name.to_string_lossy().into_owned())
}

/// `encodeURIComponent`, back again.
fn decode(text: &str) -> String {
    let mut bytes = Vec::with_capacity(text.len());
    let mut rest = text.as_bytes();
    while let [first, tail @ ..] = rest {
        let escaped = (*first == b'%')
            .then(|| tail.get(..2))
            .flatten()
            .and_then(|hex| std::str::from_utf8(hex).ok())
            .and_then(|hex| u8::from_str_radix(hex, 16).ok());
        bytes.push(escaped.unwrap_or(*first));
        rest = if escaped.is_some() { &tail[2..] } else { tail };
    }
    String::from_utf8_lossy(&bytes).into_owned()
}

/// The words of the macOS menu bar. The app has no translations of its own.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MenuWords {
    about: String,
    settings: String,
    services: String,
    hide: String,
    hide_others: String,
    show_all: String,
    quit: String,
    edit: String,
    undo: String,
    redo: String,
    cut: String,
    copy: String,
    paste: String,
    select_all: String,
    view: String,
    fullscreen: String,
    window: String,
    minimize: String,
    zoom: String,
    close: String,
}

/// macOS keeps an app's menus at the top of the screen; elsewhere the window has none.
#[tauri::command]
pub async fn set_menu<R: Runtime>(app: AppHandle<R>, words: MenuWords) -> Result<(), ()> {
    if !cfg!(target_os = "macos") {
        return Ok(());
    }
    let handle = app.clone();
    app.run_on_main_thread(move || {
        if let Ok(menu) = menu_bar(&handle, &words) {
            let _ = handle.set_menu(menu);
        }
    })
    .map_err(|_| ())
}

fn menu_bar<R: Runtime>(app: &AppHandle<R>, words: &MenuWords) -> tauri::Result<Menu<R>> {
    let line = || PredefinedMenuItem::separator(app);
    Menu::with_items(
        app,
        &[
            &Submenu::with_items(
                app,
                "Rimpo",
                true,
                &[
                    &PredefinedMenuItem::about(app, Some(&words.about), None)?,
                    &line()?,
                    &MenuItem::with_id(app, SETTINGS, &words.settings, true, Some("CmdOrCtrl+,"))?,
                    &line()?,
                    &PredefinedMenuItem::services(app, Some(&words.services))?,
                    &line()?,
                    &PredefinedMenuItem::hide(app, Some(&words.hide))?,
                    &PredefinedMenuItem::hide_others(app, Some(&words.hide_others))?,
                    &PredefinedMenuItem::show_all(app, Some(&words.show_all))?,
                    &line()?,
                    &PredefinedMenuItem::quit(app, Some(&words.quit))?,
                ],
            )?,
            &Submenu::with_items(
                app,
                &words.edit,
                true,
                &[
                    &PredefinedMenuItem::undo(app, Some(&words.undo))?,
                    &PredefinedMenuItem::redo(app, Some(&words.redo))?,
                    &line()?,
                    &PredefinedMenuItem::cut(app, Some(&words.cut))?,
                    &PredefinedMenuItem::copy(app, Some(&words.copy))?,
                    &PredefinedMenuItem::paste(app, Some(&words.paste))?,
                    &PredefinedMenuItem::select_all(app, Some(&words.select_all))?,
                ],
            )?,
            &Submenu::with_items(
                app,
                &words.view,
                true,
                &[&PredefinedMenuItem::fullscreen(
                    app,
                    Some(&words.fullscreen),
                )?],
            )?,
            &Submenu::with_id_and_items(
                app,
                WINDOW_SUBMENU_ID,
                &words.window,
                true,
                &[
                    &PredefinedMenuItem::minimize(app, Some(&words.minimize))?,
                    &PredefinedMenuItem::maximize(app, Some(&words.zoom))?,
                    &line()?,
                    &PredefinedMenuItem::close_window(app, Some(&words.close))?,
                ],
            )?,
        ],
    )
}

/// The system's title bar in the color of the navigation below it, as macOS gets from
/// `titleBarStyle` and `backgroundColor` in tauri.conf.json. Windows 10 keeps its own color.
#[cfg(windows)]
mod title_bar {
    use tauri::{Runtime, WebviewWindow};
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR,
    };

    // 0x00BBGGRR
    const PETROL: u32 = 0x0038_2C18;
    const WHITE: u32 = 0x00FF_FFFF;

    pub fn paint<R: Runtime>(window: &WebviewWindow<R>) {
        let Ok(handle) = window.hwnd() else { return };
        for (attribute, color) in [(DWMWA_CAPTION_COLOR, PETROL), (DWMWA_TEXT_COLOR, WHITE)] {
            // SAFETY: the window is alive, and the value is a color of the size given.
            let _ = unsafe {
                DwmSetWindowAttribute(
                    handle,
                    attribute,
                    std::ptr::from_ref(&color).cast(),
                    size_of::<u32>() as u32,
                )
            };
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{decode, file_name};

    #[test]
    fn a_name_survives_the_header() {
        assert_eq!(decode("Relat%C3%B3rio%20100%25.pdf"), "Relatório 100%.pdf");
        assert_eq!(decode("50%"), "50%");
        assert_eq!(decode("%zz%4"), "%zz%4");
    }

    #[test]
    fn a_name_is_never_a_path() {
        assert_eq!(file_name("../../.bashrc"), ".bashrc");
        assert_eq!(file_name("C:\\Windows\\a.txt"), "a.txt");
        assert_eq!(file_name(".."), "file");
        assert_eq!(file_name(""), "file");
    }
}
