import { voiceLength, voicePreview } from '../features/voice-message/voiceContent';

/**
 * Whether a new event should raise a system notification on this device.
 *
 * The push rules decide (`notify`), evaluated on the decrypted event: in encrypted rooms the
 * unread count only moves after decryption, so checking it when the event arrives missed every
 * encrypted message. Agents answer with `m.notice`, which the default rules never notify
 * (`.m.rule.suppress_notices`); an agent's notice still notifies when it is a direct
 * conversation, mentions the user, or replies to them.
 */
export type NotifyInput = {
  /** The push rules' verdict for the decrypted event. */
  pushNotify: boolean;
  msgtype: unknown;
  /** The room is one of the user's direct conversations (`m.direct`). */
  direct: boolean;
  /** `m.mentions.user_ids` names the user. */
  mentionsMe: boolean;
  /** The event replies to one of the user's own events. */
  repliesToMe: boolean;
};

export const shouldNotify = ({
  pushNotify,
  msgtype,
  direct,
  mentionsMe,
  repliesToMe,
}: NotifyInput): boolean => {
  if (pushNotify) return true;
  if (msgtype !== 'm.notice') return false;
  return direct || mentionsMe || repliesToMe;
};

export const mentionsUser = (content: Record<string, unknown>, userId: string): boolean => {
  const mentions = content['m.mentions'] as { user_ids?: unknown } | undefined;
  return Array.isArray(mentions?.user_ids) && mentions.user_ids.includes(userId);
};

export const replyTarget = (content: Record<string, unknown>): string | undefined => {
  const relates = content['m.relates_to'] as
    | { 'm.in_reply_to'?: { event_id?: unknown } }
    | undefined;
  const id = relates?.['m.in_reply_to']?.event_id;
  return typeof id === 'string' ? id : undefined;
};

export type PreviewLabels = {
  image: string;
  video: string;
  audio: string;
  voice: string;
  file: string;
};

const MEDIA: Record<string, keyof PreviewLabels> = {
  'm.image': 'image',
  'm.video': 'video',
  'm.audio': 'audio',
  'm.file': 'file',
};

const PREVIEW_CHARS = 200;

/**
 * The line a notification shows for a message: its text (from the HTML when formatted, the
 * quoted reply dropped), or a word for a photo, video, audio or file. Stickers read as photos.
 */
export const notificationPreview = (
  type: string,
  content: Record<string, unknown>,
  labels: PreviewLabels,
  plainText: (content: Record<string, unknown>) => string | undefined
): string | undefined => {
  if (type === 'm.sticker') return labels.image;
  const voiceMs = voiceLength(content);
  if (voiceMs !== undefined) return voicePreview(voiceMs, labels.voice);
  const media = typeof content.msgtype === 'string' ? MEDIA[content.msgtype] : undefined;
  if (media) return labels[media];
  const text = plainText(content)?.replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  const line = content.msgtype === 'm.emote' ? `* ${text}` : text;
  return line.length > PREVIEW_CHARS ? `${line.slice(0, PREVIEW_CHARS - 1)}…` : line;
};
