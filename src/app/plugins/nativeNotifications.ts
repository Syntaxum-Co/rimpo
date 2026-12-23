/**
 * On Linux and macOS the web view of the native app has no notifications: WebKitGTK refuses
 * them all, and WKWebView doesn't know them. `installNativeNotifications` puts a stand-in for the
 * web's `Notification` there, shown by the app itself (src-tauri/src/notifications), so the rest of
 * the page uses the same interface everywhere. Windows' web view has its own.
 */
type Invoke = (command: string, args?: object) => Promise<unknown>;
type NativeWindow = {
  __TAURI_INTERNALS__?: { invoke: Invoke };
  navigator: { userAgent: string };
  Notification?: unknown;
};

const invokeIn = (target: Window): Invoke | undefined =>
  // eslint-disable-next-line no-underscore-dangle
  (target as unknown as NativeWindow).__TAURI_INTERNALS__?.invoke;

/** Told when what `Notification.permission` says has changed. */
export const NOTIFICATION_PERMISSION_EVENT = 'rimpo-notification-permission';

const readPermission = (value: unknown): NotificationPermission =>
  value === 'granted' || value === 'default' ? value : 'denied';

const makeNotification = (target: Window, invoke: Invoke) => {
  let permission: NotificationPermission = 'denied';
  let lastKey = 0;
  const keys = new Map<string, number>();
  const current = new Map<number, unknown>();

  const learn = async (ask: boolean) => {
    const answer = await invoke('notification_permission', { ask }).catch(() => 'denied');
    const next = readPermission(answer);
    if (next !== permission) {
      permission = next;
      target.dispatchEvent(new Event(NOTIFICATION_PERMISSION_EVENT));
    }
    return permission;
  };

  const newKey = () => {
    lastKey += 1;
    return lastKey;
  };

  class NativeNotification {
    static get permission() {
      return permission;
    }

    static requestPermission() {
      return learn(true);
    }

    onclick: (() => void) | null = null;

    private readonly key: number;

    constructor(title: string, { body = '', tag }: NotificationOptions = {}) {
      // One with the same tag takes the other's place.
      this.key = (tag !== undefined && keys.get(tag)) || newKey();
      if (tag !== undefined) keys.set(tag, this.key);
      current.set(this.key, this);
      invoke('show_notification', { key: this.key, title, body })
        .then((clicked) => {
          // The system knows one notification where this replaced another: both hear the click.
          if (current.get(this.key) !== this) return;
          current.delete(this.key);
          if (clicked === true) this.onclick?.();
        })
        // The desktop's service may have gone, or the person changed their mind.
        .catch(() => learn(false));
    }

    close() {
      invoke('close_notification', { key: this.key }).catch(() => undefined);
    }
  }

  return { NativeNotification, learn };
};

export const installNativeNotifications = (target: Window): void => {
  const invoke = invokeIn(target);
  const { userAgent } = target.navigator;
  if (!invoke || /android|windows/i.test(userAgent)) return;
  const { NativeNotification, learn } = makeNotification(target, invoke);
  Object.defineProperty(target, 'Notification', { value: NativeNotification, configurable: true });
  Object.assign(target, { rimpoNativeNotifications: true });
  learn(false);
};

export const hasNativeNotifications = (): boolean =>
  (window as Window & { rimpoNativeNotifications?: boolean }).rimpoNativeNotifications === true;

/** Shows the window a clicked notification belongs to, also when it is minimized. */
export const bringAppToFront = (): void => {
  window.focus();
  invokeIn(window)?.('show_window').catch(() => undefined);
};
