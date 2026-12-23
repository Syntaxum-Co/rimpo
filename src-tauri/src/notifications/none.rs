// SPDX-License-Identifier: AGPL-3.0-only

//! Windows' web view shows the web's own notifications, and Android has Notifier.kt.

use super::Permission;

pub async fn permission(_ask: bool) -> Permission {
    Permission::Denied
}

pub async fn show(_key: u32, _title: String, _body: String) -> Result<bool, ()> {
    Err(())
}

pub async fn close(_key: u32) {}
