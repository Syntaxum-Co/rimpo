// SPDX-License-Identifier: AGPL-3.0-only

//! rimpo keeps running once its window is closed, so messages and reminders still arrive.
//!
//! On Windows and Linux an icon near the clock says so and brings the window back. On macOS an
//! app stays in the Dock without its window, as people there expect, and needs no other icon.
//! The page chooses (src/app/plugins/closedWindow.ts); until it does, closing quits.

use std::sync::atomic::{AtomicBool, Ordering};

use serde::Deserialize;
use tauri::{AppHandle, Manager, Runtime, State, Window, WindowEvent};

/// The app has no translations of its own.
#[derive(Deserialize)]
#[cfg_attr(any(target_os = "macos", mobile), allow(dead_code))]
pub struct Words {
    open: String,
    quit: String,
    /// What the icon says when pointed at.
    about: String,
}

#[derive(Default)]
pub struct Running {
    keep: AtomicBool,
    /// Nobody should be heard in a call through an app they believe is closed.
    in_call: AtomicBool,
}

/// Answers whether closing the window now leaves rimpo running. A desktop without a place for
/// the icon says no: the window would be gone with nothing to bring it back.
#[tauri::command]
pub async fn keep_running<R: Runtime>(
    app: AppHandle<R>,
    running: State<'_, Running>,
    keep: bool,
    in_call: bool,
    unread: bool,
    words: Words,
) -> Result<bool, ()> {
    let kept = place_icon(&app, keep, unread, words).await;
    running.in_call.store(in_call, Ordering::Relaxed);
    running.keep.store(kept, Ordering::Relaxed);
    Ok(kept)
}

/// Another page, such as the sign-in after signing out, has yet to choose.
pub fn page_started<R: Runtime>(app: &AppHandle<R>) {
    let running = app.state::<Running>();
    running.keep.store(false, Ordering::Relaxed);
    running.in_call.store(false, Ordering::Relaxed);
}

pub fn window_event<R: Runtime>(window: &Window<R>, event: &WindowEvent) {
    #[cfg(desktop)]
    if let WindowEvent::CloseRequested { api, .. } = event {
        let running = window.state::<Running>();
        if !running.keep.load(Ordering::Relaxed) {
            return;
        }
        api.prevent_close();
        if running.in_call.load(Ordering::Relaxed) {
            let _ = window.minimize();
            return;
        }
        if window.hide().is_ok() {
            if let Some(page) = window.get_webview_window(window.label()) {
                let _ = page.eval("window.dispatchEvent(new Event('rimpo-window-closed'))");
            }
        }
    }
    #[cfg(mobile)]
    let _ = (window, event);
}

/// Also for a second start of the app, and the Dock.
#[cfg(desktop)]
pub fn show<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        // Each may be refused by the window manager; the others are still worth trying.
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(target_os = "macos")]
async fn place_icon<R: Runtime>(_: &AppHandle<R>, keep: bool, _: bool, _: Words) -> bool {
    keep
}

#[cfg(mobile)]
async fn place_icon<R: Runtime>(_: &AppHandle<R>, _: bool, _: bool, _: Words) -> bool {
    false
}

#[cfg(any(windows, target_os = "linux"))]
async fn place_icon<R: Runtime>(
    app: &AppHandle<R>,
    keep: bool,
    unread: bool,
    words: Words,
) -> bool {
    let keep = keep && icon::has_place().await;
    let (sender, receiver) = tauri::async_runtime::channel(1);
    let mut receiver = receiver;
    let handle = app.clone();
    // Menus belong to the main thread.
    let asked = app.run_on_main_thread(move || {
        let placed = if keep {
            icon::place(&handle, unread, &words).is_ok()
        } else {
            handle.remove_tray_by_id(icon::ID);
            false
        };
        let _ = sender.try_send(placed);
    });
    asked.is_ok() && receiver.recv().await.unwrap_or(false)
}

#[cfg(any(windows, target_os = "linux"))]
mod icon {
    use tauri::{
        image::Image,
        include_image,
        menu::{Menu, MenuItem},
        tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
        AppHandle, Runtime,
    };

    use super::{show, Words};

    pub const ID: &str = "rimpo";
    const PLAIN: Image<'_> = include_image!("icons/tray.png");
    const UNREAD: Image<'_> = include_image!("icons/tray-unread.png");

    pub fn place<R: Runtime>(app: &AppHandle<R>, unread: bool, words: &Words) -> tauri::Result<()> {
        let menu = Menu::with_items(
            app,
            &[
                &MenuItem::with_id(app, "open", &words.open, true, None::<&str>)?,
                &MenuItem::with_id(app, "quit", &words.quit, true, None::<&str>)?,
            ],
        )?;
        let picture = if unread { UNREAD } else { PLAIN };
        if let Some(icon) = app.tray_by_id(ID) {
            icon.set_icon(Some(picture))?;
            icon.set_menu(Some(menu))?;
            return icon.set_tooltip(Some(&words.about));
        }
        TrayIconBuilder::with_id(ID)
            .icon(picture)
            .tooltip(&words.about)
            .menu(&menu)
            // On Windows a click opens the app and the right button opens the menu. Linux only
            // has the menu.
            .show_menu_on_left_click(false)
            .on_menu_event(|app, event| match event.id().as_ref() {
                "open" => show(app),
                "quit" => app.exit(0),
                _ => {}
            })
            .on_tray_icon_event(|icon, event| {
                if let TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } = event
                {
                    show(icon.app_handle());
                }
            })
            .build(app)?;
        Ok(())
    }

    #[cfg(windows)]
    pub async fn has_place() -> bool {
        true
    }

    /// GNOME has none without an extension.
    #[cfg(target_os = "linux")]
    pub async fn has_place() -> bool {
        #[zbus::proxy(
            interface = "org.kde.StatusNotifierWatcher",
            default_service = "org.kde.StatusNotifierWatcher",
            default_path = "/StatusNotifierWatcher",
            gen_blocking = false
        )]
        trait Watcher {
            #[zbus(property)]
            fn is_status_notifier_host_registered(&self) -> zbus::Result<bool>;
        }
        let answer = async {
            let connection = zbus::Connection::session().await?;
            WatcherProxy::new(&connection)
                .await?
                .is_status_notifier_host_registered()
                .await
        };
        answer.await.unwrap_or(false)
    }
}
