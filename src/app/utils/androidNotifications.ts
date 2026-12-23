import type { TFunction } from 'i18next';

export type AndroidNotificationPermission = 'prompt' | 'granted' | 'denied';

type AndroidNotificationBridge = {
  /** A command, or a JSON notification made by ``androidNotification``. */
  postMessage: (command: 'state' | 'request' | string) => void;
  onmessage: ((event: MessageEvent<string>) => void) | null;
};

export const androidNotificationBridge = () =>
  (window as Window & { rimpoAndroidNotifications?: AndroidNotificationBridge })
    .rimpoAndroidNotifications;

/** The words around what people write, in the person's language: the app itself has none. */
export type AndroidWords = Record<
  | 'summary'
  | 'public'
  | 'me'
  | 'invite'
  | 'image'
  | 'video'
  | 'audio'
  | 'voice'
  | 'file'
  | 'channel'
  | 'channelDescription'
  | 'background'
  | 'backgroundChannel'
  | 'backgroundDescription'
  | 'signIn'
  | 'reply'
  | 'read'
  | 'replyFailed'
  | 'readFailed'
  | 'reminder'
  | 'reminderFrom'
  | 'reminderMessage'
  | 'incomingVoice'
  | 'incomingVideo'
  | 'accept'
  | 'decline'
  | 'missedCall'
  | 'callStarted'
  | 'callChannel'
  | 'callChannelDescription',
  string
>;

export type AndroidReminder = {
  room: string;
  event: string;
  due: number;
  /** The room's name. */
  title?: string;
  /** Whose message it is; the app asks the server when the page doesn't know. */
  text?: string;
  direct: boolean;
};

export type AndroidNotification =
  | {
      /** Sent at every start and change; the app keeps it for when there is no page. */
      type: 'config';
      /** Receive messages while the app is not on screen. */
      enabled: boolean;
      privateReceipts: boolean;
      words: AndroidWords;
    }
  | {
      type: 'message';
      /**
       * Names the message. The background service may have shown it already; then only its text
       * is replaced.
       */
      event: string;
      time: number;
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
    }
  /** On screen when it arrived, so the background service must not show it later. */
  | { type: 'seen'; event: string }
  /** `key` names the invitation, as `event` does a message. */
  | { type: 'invite'; key: string; title: string; body: string }
  | { type: 'about'; title: string; body: string }
  /** What to ring for when there is no page; replaces the list from before. */
  | { type: 'reminders'; items: AndroidReminder[] }
  | { type: 'clear'; room: string }
  /** Answered, declined, ignored or over: the app must not ring for it, nor call it missed. */
  | { type: 'callDone'; event: string }
  /** The answer to a `NotificationAction`: done, or say on the notification that it failed. */
  | { type: 'actionDone'; id: number; ok: boolean };

export const androidWords = (t: TFunction): AndroidWords => ({
  // Android fills in the counts.
  summary: t('Desktop.notifications.summary', { messages: '%1$d', rooms: '%2$d' }),
  public: t('Desktop.notifications.public'),
  me: t('Desktop.notifications.me'),
  invite: t('Desktop.notifications.invite'),
  image: t('Desktop.notifications.image'),
  video: t('Desktop.notifications.video'),
  audio: t('Desktop.notifications.audio'),
  voice: t('Voice.message'),
  file: t('Desktop.notifications.file'),
  channel: t('Common.channel'),
  channelDescription: t('Common.channel_description'),
  background: t('Phone.background.running'),
  backgroundChannel: t('Phone.background.channel'),
  backgroundDescription: t('Phone.background.channel_description'),
  signIn: t('Phone.background.sign_in'),
  reply: t('Phone.message.reply'),
  read: t('Phone.roomActions.mark_read'),
  replyFailed: t('Desktop.notifications.reply_failed'),
  readFailed: t('Desktop.notifications.read_failed'),
  reminder: t('Reminders.reminder'),
  reminderFrom: t('Reminders.message_from', { name: '%1$s' }),
  reminderMessage: t('Room.saved.no_text'),
  incomingVoice: t('Phone.call.incoming_voice'),
  incomingVideo: t('Phone.call.incoming_video'),
  accept: t('Phone.call.accept'),
  decline: t('Phone.call.decline'),
  missedCall: t('Phone.call.missed'),
  callStarted: t('Phone.call.started_line'),
  callChannel: t('Phone.call.channel'),
  callChannelDescription: t('Phone.call.channel_description'),
});

/** The JSON the Android app shows as a notification (see `showFromJson` in MainActivity.kt). */
export const androidNotification = (notification: AndroidNotification): string =>
  JSON.stringify(notification);

/** The event the Android app dispatches when a notification for a room is tapped. */
export const OPEN_ROOM_EVENT = 'rimpo-open-room';

/** The app gives the page the call that rang without it, on `window.rimpoOpenCall`. */
export const OPEN_CALL_EVENT = 'rimpo-open-call';
export type AndroidCall = {
  room: string;
  event: string;
  sender: string;
  video: boolean;
  until: number;
  /** The person accepted it already. */
  answer: boolean;
};

export const parseAndroidCall = (value: unknown): AndroidCall | undefined => {
  if (typeof value !== 'object' || value === null) return undefined;
  const { room, event, sender, video, until, answer } = value as Record<string, unknown>;
  if (typeof room !== 'string' || typeof event !== 'string') return undefined;
  if (typeof sender !== 'string' || typeof until !== 'number') return undefined;
  return { room, event, sender, until, video: video === true, answer: answer === true };
};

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
