// SPDX-License-Identifier: AGPL-3.0-only

//! UNUserNotificationCenter. It needs a signed app bundle: without one, asking is refused.

use std::time::Duration;

use mac_usernotifications::{
    cancel_pending, close_delivered, get_notification_settings, request_auth, AuthorizationStatus,
    Notification,
};

use super::Permission;

/// With an end the library waits for the click alone. Without one it asks the system twice a
/// second, for each notification, whether it is still there.
const KEPT: Duration = Duration::from_secs(24 * 60 * 60);

fn id(key: u32) -> String {
    format!("rimpo-{key}")
}

pub async fn permission(ask: bool) -> Permission {
    match get_notification_settings()
        .await
        .map(|now| now.authorization_status)
    {
        Ok(AuthorizationStatus::NotDetermined) if ask => match request_auth().await {
            Ok(true) => Permission::Granted,
            _ => Permission::Denied,
        },
        Ok(AuthorizationStatus::NotDetermined) => Permission::Default,
        Ok(AuthorizationStatus::Denied) | Err(_) => Permission::Denied,
        Ok(_) => Permission::Granted,
    }
}

pub async fn show(key: u32, title: String, body: String) -> Result<bool, ()> {
    let shown = Notification::new()
        .id(&id(key))
        .title(title)
        .message(body)
        .timeout(KEPT)
        .send()
        .await
        .map_err(|_| ())?;
    // Replaced or closed by the page: nobody clicked.
    Ok(shown
        .response()
        .await
        .is_ok_and(|response| response.is_default_action()))
}

pub async fn close(key: u32) {
    cancel_pending(&id(key)).await;
    close_delivered(&id(key)).await;
}
