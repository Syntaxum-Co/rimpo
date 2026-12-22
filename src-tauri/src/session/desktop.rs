// SPDX-License-Identifier: AGPL-3.0-only

//! Windows Credential Manager, the macOS login keychain, or the Linux Secret Service.
//!
//! The store is opened for every operation, so a Secret Service that starts or unlocks after
//! rimpo did is found on the next try.

use keyring_core::{api::CredentialStoreApi, Entry, Error};
use tauri::{AppHandle, Runtime};

use super::{Result, StorageError, Vault};

/// Development builds share the release's identifier but not its page storage, so they get
/// their own entry.
#[cfg(debug_assertions)]
const SERVICE: &str = "com.rimpo.workspace.dev";
#[cfg(not(debug_assertions))]
const SERVICE: &str = "com.rimpo.workspace";
const ACCOUNT: &str = "matrix-session";

pub struct Keyring {
    service: &'static str,
}

pub fn vault<R: Runtime>(_app: &AppHandle<R>) -> Keyring {
    Keyring { service: SERVICE }
}

impl Keyring {
    #[cfg(target_os = "windows")]
    fn entry(&self) -> keyring_core::Result<Entry> {
        // The default persistence roams with a domain profile; this session is one device's.
        let modifiers = std::collections::HashMap::from([("persistence", "Local")]);
        windows_native_keyring_store::Store::new()?.build(self.service, ACCOUNT, Some(&modifiers))
    }

    #[cfg(target_os = "macos")]
    fn entry(&self) -> keyring_core::Result<Entry> {
        apple_native_keyring_store::keychain::Store::new()?.build(self.service, ACCOUNT, None)
    }

    #[cfg(target_os = "linux")]
    fn entry(&self) -> keyring_core::Result<Entry> {
        let modifiers = std::collections::HashMap::from([("label", "rimpo Matrix session")]);
        zbus_secret_service_keyring_store::Store::new()?.build(
            self.service,
            ACCOUNT,
            Some(&modifiers),
        )
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    fn entry(&self) -> keyring_core::Result<Entry> {
        Err(Error::NoDefaultStore)
    }
}

fn code(error: Error) -> StorageError {
    match error {
        Error::TooLong(..) => StorageError::TooLarge,
        Error::BadEncoding(_)
        | Error::BadDataFormat(..)
        | Error::BadStoreFormat(_)
        | Error::Ambiguous(_) => StorageError::Unreadable,
        _ => StorageError::Unavailable,
    }
}

impl Vault for Keyring {
    fn read(&self) -> Result<Option<Vec<u8>>> {
        match self.entry().and_then(|entry| entry.get_secret()) {
            Ok(secret) => Ok(Some(secret)),
            Err(Error::NoEntry) => Ok(None),
            Err(error) => Err(code(error)),
        }
    }

    fn write(&self, secret: &[u8]) -> Result<()> {
        self.entry()
            .and_then(|entry| entry.set_secret(secret))
            .map_err(code)
    }

    fn clear(&self) -> Result<()> {
        match self.entry().and_then(|entry| entry.delete_credential()) {
            Ok(()) | Err(Error::NoEntry) => Ok(()),
            Err(error) => Err(code(error)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::{load, save, tests::session};
    use super::*;

    const TEST: Keyring = Keyring {
        service: "com.rimpo.workspace.test",
    };

    /// Uses the machine's real store, under its own service name. Run it on a desktop session
    /// with `cargo test -- --ignored real_store`.
    #[test]
    #[ignore = "needs an unlocked platform keyring"]
    fn real_store_round_trip() {
        TEST.clear().unwrap();
        assert!(load(&TEST).unwrap().is_none());
        save(&TEST, &session("first")).unwrap();
        save(&TEST, &session("second")).unwrap();
        assert!(load(&TEST).unwrap() == Some(session("second")));
        TEST.clear().unwrap();
        TEST.clear().unwrap();
        assert!(load(&TEST).unwrap().is_none());
    }

    /// Run it with no session bus: `DBUS_SESSION_BUS_ADDRESS=unix:path=/nonexistent`.
    #[test]
    #[cfg(target_os = "linux")]
    #[ignore = "needs a machine without a Secret Service"]
    fn missing_store_is_unavailable() {
        assert_eq!(load(&TEST).err(), Some(StorageError::Unavailable));
        assert_eq!(TEST.write(b"x"), Err(StorageError::Unavailable));
        assert_eq!(TEST.clear(), Err(StorageError::Unavailable));
    }

    #[test]
    fn errors_become_codes_without_the_stored_bytes() {
        let secret = b"syt_secret".to_vec();
        assert_eq!(code(Error::BadEncoding(secret)), StorageError::Unreadable);
        assert_eq!(
            code(Error::TooLong("secret".into(), 2560)),
            StorageError::TooLarge
        );
        assert_eq!(code(Error::NoDefaultStore), StorageError::Unavailable);
    }
}
