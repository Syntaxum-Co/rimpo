// SPDX-License-Identifier: AGPL-3.0-only

//! The signed-in Matrix session in the platform's secure storage.
//!
//! The page may load, save and clear one session, nothing else: it names no service, account or
//! file. Errors are bare codes, because the stores' own errors can carry the stored bytes.

use serde::{Deserialize, Serialize};
use tauri::{
    async_runtime::{spawn_blocking, Mutex},
    AppHandle, Runtime,
};

#[cfg(target_os = "android")]
pub mod android;
#[cfg(not(target_os = "android"))]
mod desktop;

#[cfg(target_os = "android")]
use android::vault;
#[cfg(not(target_os = "android"))]
use desktop::vault;

/// No `Debug`: it would print the access token.
#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Session {
    base_url: String,
    user_id: String,
    device_id: String,
    access_token: String,
}

/// What the page learns about a failure.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum StorageError {
    /// The store is missing, locked, or refused access.
    Unavailable,
    /// Something is stored, but it is not a session this version can read.
    Unreadable,
    /// The store does not accept a session this long.
    #[cfg_attr(target_os = "android", allow(dead_code))]
    TooLarge,
}

type Result<T> = std::result::Result<T, StorageError>;

/// One slot of secure storage.
trait Vault {
    fn read(&self) -> Result<Option<Vec<u8>>>;
    fn write(&self, secret: &[u8]) -> Result<()>;
    /// Clearing an empty slot succeeds.
    fn clear(&self) -> Result<()>;
}

fn load(vault: &impl Vault) -> Result<Option<Session>> {
    vault
        .read()?
        .map(|bytes| serde_json::from_slice(&bytes).map_err(|_| StorageError::Unreadable))
        .transpose()
}

fn save(vault: &impl Vault, session: &Session) -> Result<()> {
    let bytes = serde_json::to_vec(session).map_err(|_| StorageError::Unreadable)?;
    vault.write(&bytes)
}

/// Runs a storage operation off the main thread, one at a time and in the order they came. A
/// keychain may wait for its owner to unlock it, and the window has to stay alive meanwhile.
async fn blocking<T: Send + 'static>(
    operation: impl FnOnce() -> Result<T> + Send + 'static,
) -> Result<T> {
    // Tokio's lock is first come, first served; the standard library's is not.
    static ONE_AT_A_TIME: Mutex<()> = Mutex::const_new(());
    let turn = ONE_AT_A_TIME.lock().await;
    spawn_blocking(move || {
        let _turn = turn;
        operation()
    })
    .await
    .unwrap_or(Err(StorageError::Unavailable))
}

#[tauri::command]
pub async fn load_session<R: Runtime>(app: AppHandle<R>) -> Result<Option<Session>> {
    blocking(move || load(&vault(&app))).await
}

#[tauri::command]
pub async fn save_session<R: Runtime>(app: AppHandle<R>, session: Session) -> Result<()> {
    blocking(move || save(&vault(&app), &session)).await
}

#[tauri::command]
pub async fn clear_session<R: Runtime>(app: AppHandle<R>) -> Result<()> {
    blocking(move || vault(&app).clear()).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    #[derive(Default)]
    struct Memory(RefCell<Option<Vec<u8>>>);

    impl Vault for Memory {
        fn read(&self) -> Result<Option<Vec<u8>>> {
            Ok(self.0.borrow().clone())
        }
        fn write(&self, secret: &[u8]) -> Result<()> {
            *self.0.borrow_mut() = Some(secret.to_vec());
            Ok(())
        }
        fn clear(&self) -> Result<()> {
            *self.0.borrow_mut() = None;
            Ok(())
        }
    }

    pub(super) fn session(token: &str) -> Session {
        Session {
            base_url: "https://matrix.example".into(),
            user_id: "@alice:example".into(),
            device_id: "DEVICE".into(),
            access_token: token.into(),
        }
    }

    #[test]
    fn saves_replaces_and_clears_one_session() {
        let vault = Memory::default();
        assert!(load(&vault).unwrap().is_none());
        save(&vault, &session("first")).unwrap();
        save(&vault, &session("second")).unwrap();
        assert!(load(&vault).unwrap() == Some(session("second")));
        vault.clear().unwrap();
        vault.clear().unwrap();
        assert!(load(&vault).unwrap().is_none());
    }

    #[test]
    fn unreadable_content_is_an_error_and_not_a_missing_session() {
        for content in ["", "{}", "not json", r#"{"accessToken":"secret"}"#] {
            let vault = Memory(RefCell::new(Some(content.into())));
            assert_eq!(load(&vault).err(), Some(StorageError::Unreadable));
        }
    }

    #[test]
    fn the_page_reads_and_writes_the_names_it_uses() {
        let json = serde_json::to_value(session("token")).unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "baseUrl": "https://matrix.example",
                "userId": "@alice:example",
                "deviceId": "DEVICE",
                "accessToken": "token"
            })
        );
        assert_eq!(
            serde_json::to_value(StorageError::TooLarge).unwrap(),
            "too_large"
        );
    }

    #[test]
    fn a_panicking_store_reports_unavailable_and_the_next_operation_still_runs() {
        tauri::async_runtime::block_on(async {
            let failed = blocking(|| -> Result<()> { panic!("store bug") }).await;
            assert_eq!(failed, Err(StorageError::Unavailable));
            assert_eq!(blocking(|| Ok(1)).await, Ok(1));
        });
    }
}
