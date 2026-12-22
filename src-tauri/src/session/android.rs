// SPDX-License-Identifier: AGPL-3.0-only

//! Android: android-overlay/SecureSessionPlugin.kt encrypts the session with a Keystore key.
//!
//! The plugin is called from Rust only. The page has no permission for it, and reaches it
//! through the same three commands as on desktop.

use serde::{Deserialize, Serialize};
use tauri::{
    plugin::{Builder, PluginHandle, TauriPlugin},
    AppHandle, Manager, Runtime,
};

use super::{Result, StorageError, Vault};

/// Empty when the Kotlin class could not be loaded: the app still starts, without secure storage.
pub struct Keystore<R: Runtime>(Option<PluginHandle<R>>);

#[derive(Serialize)]
struct SaveArgs<'a> {
    session: &'a str,
}

#[derive(Deserialize)]
struct Loaded {
    session: Option<String>,
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("secure-session")
        .setup(|app, api| {
            let handle = api.register_android_plugin("com.rimpo.workspace", "SecureSessionPlugin");
            app.manage(Keystore(handle.ok()));
            Ok(())
        })
        .build()
}

pub fn vault<R: Runtime>(app: &AppHandle<R>) -> Keystore<R> {
    Keystore(
        app.try_state::<Keystore<R>>()
            .and_then(|state| state.0.clone()),
    )
}

impl<R: Runtime> Keystore<R> {
    fn plugin(&self) -> Result<&PluginHandle<R>> {
        self.0.as_ref().ok_or(StorageError::Unavailable)
    }
}

impl<R: Runtime> Vault for Keystore<R> {
    fn read(&self) -> Result<Option<Vec<u8>>> {
        self.plugin()?
            .run_mobile_plugin::<Loaded>("load", ())
            .map(|loaded| loaded.session.map(String::into_bytes))
            .map_err(|_| StorageError::Unavailable)
    }

    fn write(&self, secret: &[u8]) -> Result<()> {
        let session = std::str::from_utf8(secret).map_err(|_| StorageError::Unreadable)?;
        self.plugin()?
            .run_mobile_plugin::<()>("save", SaveArgs { session })
            .map_err(|_| StorageError::Unavailable)
    }

    fn clear(&self) -> Result<()> {
        self.plugin()?
            .run_mobile_plugin::<()>("clear", ())
            .map_err(|_| StorageError::Unavailable)
    }
}
