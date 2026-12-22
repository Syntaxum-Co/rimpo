import type { TFunction } from 'i18next';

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
      /** Whether the person may write there: shows Reply. */
      canReply: boolean;
      /** Words in the person's language for the group summary and the lock screen. */
      labels: {
        summary: string;
        public: string;
        me: string;
        channel: string;
        channelDescription: string;
        reply: string;
        read: string;
        replyFailed: string;
        readFailed: string;
      };
    }
  | { type: 'invite'; title: string; body: string }
  | { type: 'clear'; room: string }
  /** The answer to a `NotificationAction`: done, or say on the notification that it failed. */
  | { type: 'actionDone'; id: number; ok: boolean };

/** The words a message's notification needs around what the message says. */
export const androidMessageLabels = (
  t: TFunction
): Extract<AndroidNotification, { type: 'message' }>['labels'] => ({
  // Android fills in the counts.
  summary: t('Desktop.notifications.summary', { messages: '%1$d', rooms: '%2$d' }),
  public: t('Desktop.notifications.public'),
  me: t('Desktop.notifications.me'),
  channel: t('Common.channel'),
  channelDescription: t('Common.channel_description'),
  reply: t('Phone.message.reply'),
  read: t('Phone.roomActions.mark_read'),
  replyFailed: t('Desktop.notifications.reply_failed'),
  readFailed: t('Desktop.notifications.read_failed'),
});

/** The JSON the Android app shows as a notification (title, text, and the room a tap opens). */
export const androidNotification = (notification: AndroidNotification): string =>
  JSON.stringify(notification);

/** The event the Android app dispatches when a notification for a room is tapped. */
export const OPEN_ROOM_EVENT = 'rimpo-open-room';

/** Reply (with a text) or Mark as read (without) was tapped on a room's notification. */
export const NOTIFICATION_ACTION_EVENT = 'rimpo-notification-action';
export type NotificationAction = { id: number; room: string; text?: string };

/** Reads the event's detail; undefined unless it is an action on a room. */
export const parseNotificationAction = (detail: unknown): NotificationAction | undefined => {
  if (typeof detail !== 'object' || detail === null) return undefined;
  const { id, room, text } = detail as Record<string, unknown>;
  if (typeof id !== 'number' || typeof room !== 'string') return undefined;
  return { id, room, text: typeof text === 'string' && text.trim() ? text : undefined };
};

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
