export type AndroidNotificationPermission = 'prompt' | 'granted' | 'denied';

type AndroidNotificationBridge = {
  /** A command, or a JSON notification made by ``androidNotification``. */
  postMessage: (command: 'state' | 'request' | 'message' | 'invite' | string) => void;
  onmessage: ((event: MessageEvent<string>) => void) | null;
};

export const androidNotificationBridge = () =>
  (window as Window & { rimpoAndroidNotifications?: AndroidNotificationBridge })
    .rimpoAndroidNotifications;

export type AndroidNotification =
  | {
      type: 'message';
      /** The room's name. */
      title: string;
      sender: string;
      /** The message's text, shown once the phone is unlocked. */
      body: string;
      /** The room a tap opens; its messages share one notification. */
      room: string;
      direct: boolean;
      /** Words in the person's language for the group summary and the lock screen. */
      labels: {
        summary: string;
        public: string;
        me: string;
        channel: string;
        channelDescription: string;
      };
    }
  | { type: 'invite'; title: string; body: string }
  | { type: 'clear'; room: string };

/** The JSON the Android app shows as a notification (title, text, and the room a tap opens). */
export const androidNotification = (notification: AndroidNotification): string =>
  JSON.stringify(notification);

/** The event the Android app dispatches when a notification for a room is tapped. */
export const OPEN_ROOM_EVENT = 'rimpo-open-room';

const ASKED_KEY = 'rimpo.notificationPermissionAsked';

/** Ask once, on the first start after login, so notifications work without a trip to settings. */
export const askAndroidNotificationsOnce = () => {
  const bridge = androidNotificationBridge();
  if (!bridge) return;
  try {
    if (localStorage.getItem(ASKED_KEY)) return;
    localStorage.setItem(ASKED_KEY, '1');
  } catch {
    return;
  }
  // The app shows the system prompt only while the permission is still undecided.
  bridge.postMessage('request');
};
