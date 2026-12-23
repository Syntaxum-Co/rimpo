// SPDX-License-Identifier: AGPL-3.0-only

//! The desktop's notification service (org.freedesktop.Notifications), over D-Bus.

use std::collections::HashMap;

use futures_util::StreamExt;
use tauri::async_runtime::Mutex;
use zbus::{proxy, zvariant::Value, Connection};

use super::Permission;

#[proxy(
    interface = "org.freedesktop.Notifications",
    default_service = "org.freedesktop.Notifications",
    default_path = "/org/freedesktop/Notifications",
    gen_blocking = false
)]
trait Notifications {
    fn get_capabilities(&self) -> zbus::Result<Vec<String>>;

    #[allow(clippy::too_many_arguments)]
    fn notify(
        &self,
        app_name: &str,
        replaces_id: u32,
        app_icon: &str,
        summary: &str,
        body: &str,
        actions: &[&str],
        hints: HashMap<&str, Value<'_>>,
        expire_timeout: i32,
    ) -> zbus::Result<u32>;

    fn close_notification(&self, id: u32) -> zbus::Result<()>;
}

/// The page's keys of what is on screen, with the service's own numbers.
static SHOWN: Mutex<Option<HashMap<u32, u32>>> = Mutex::const_new(None);

async fn service() -> zbus::Result<NotificationsProxy<'static>> {
    static CONNECTION: Mutex<Option<Connection>> = Mutex::const_new(None);
    let mut kept = CONNECTION.lock().await;
    let connection = match kept.as_ref() {
        Some(connection) => connection.clone(),
        None => kept.insert(Connection::session().await?).clone(),
    };
    NotificationsProxy::new(&connection).await
}

/// Many desktops read tags in the text, so a room's name could make a link or an image.
fn plain(body: &str, capabilities: &[String]) -> String {
    if !capabilities.iter().any(|one| one == "body-markup") {
        return body.to_owned();
    }
    body.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

/// There is no permission to ask for; the desktop only has to have the service.
pub async fn permission(_ask: bool) -> Permission {
    let answer = async { service().await?.get_capabilities().await };
    match answer.await {
        Ok(_) => Permission::Granted,
        Err(_) => Permission::Denied,
    }
}

pub async fn show(key: u32, title: String, body: String) -> Result<bool, ()> {
    present(key, &title, &body).await.map_err(|_| ())
}

async fn present(key: u32, title: &str, body: &str) -> zbus::Result<bool> {
    let service = service().await?;
    let capabilities = service.get_capabilities().await?;
    // Listening starts first: the person can be faster than the answer. Both signals come through
    // one stream, because a click is followed by the end and must not be overtaken by it.
    let mut signals = service.inner().receive_all_signals().await?;

    let id = {
        let mut shown = SHOWN.lock().await;
        let shown = shown.get_or_insert_with(HashMap::new);
        let hints = HashMap::from([
            ("desktop-entry", Value::from("rimpo")),
            ("category", Value::from("im.received")),
            // The page plays the sound, if the person wants one.
            ("suppress-sound", Value::from(true)),
        ]);
        let id = service
            .notify(
                "rimpo",
                shown.get(&key).copied().unwrap_or(0),
                "rimpo",
                title,
                &plain(body, &capabilities),
                &["default", ""],
                hints,
                -1,
            )
            .await?;
        shown.insert(key, id);
        id
    };

    let mut clicked = false;
    while let Some(signal) = signals.next().await {
        let header = signal.header();
        let body = signal.body();
        match header.member().map(|name| name.as_str()) {
            Some("ActionInvoked") => {
                clicked = body
                    .deserialize::<(u32, &str)>()
                    .is_ok_and(|(one, _)| one == id);
                if clicked {
                    break;
                }
            }
            Some("NotificationClosed")
                if body
                    .deserialize::<(u32, u32)>()
                    .is_ok_and(|(one, _)| one == id) =>
            {
                break;
            }
            _ => {}
        }
    }
    let mut shown = SHOWN.lock().await;
    if let Some(shown) = shown.as_mut() {
        if shown.get(&key) == Some(&id) {
            shown.remove(&key);
        }
    }
    if clicked {
        // Not every desktop takes it away by itself. It may be gone already.
        let _ = service.close_notification(id).await;
    }
    Ok(clicked)
}

pub async fn close(key: u32) {
    let id = SHOWN
        .lock()
        .await
        .as_ref()
        .and_then(|shown| shown.get(&key).copied());
    if let (Some(id), Ok(service)) = (id, service().await) {
        // It may be gone already.
        let _ = service.close_notification(id).await;
    }
}

#[cfg(test)]
mod tests {
    use super::plain;

    #[test]
    fn leaves_no_tags_to_a_desktop_that_reads_them() {
        let markup = ["body".to_owned(), "body-markup".to_owned()];
        assert_eq!(
            plain("<b>a</b> & b", &markup),
            "&lt;b&gt;a&lt;/b&gt; &amp; b"
        );
        assert_eq!(plain("<b>", &[]), "<b>");
    }
}
