import type { RoomToUnread } from '../../../types/matrix/room';
import { messagePreviewText } from '../../utils/previewText';
import { trimReplyFromBody } from '../../utils/room';
import { isPollStartType } from '../polls/pollContent';
import { voiceLength } from '../voice-message/voiceContent';
import { getThreadRootId } from '../../pages/client/inbox/notificationTimeline';
import { isRoomMentioned } from '../../pages/client/phone/data/conversations';
import type { PreviewInput } from '../../pages/client/phone/data/preview';

export type ActivityFilter = 'all' | 'mentions' | 'invites';

/** The filter chips, in order, with their translation keys. */
export const ACTIVITY_FILTERS: ReadonlyArray<{ key: ActivityFilter; label: string }> = [
  { key: 'all', label: 'Phone.activity.filter_all' },
  { key: 'mentions', label: 'Phone.activity.filter_mentions' },
  { key: 'invites', label: 'Phone.activity.filter_invites' },
];

/** The rooms among these with unread messages that mention you. */
export const mentionedRooms = (roomIds: Iterable<string>, unread: RoomToUnread): string[] =>
  Array.from(new Set(roomIds)).filter((id) => isRoomMentioned(unread, id));

/**
 * The Activity tab's coral dot: something that asks for you (a pending invite or
 * request, a due reminder), or an unread mention in one of these rooms (the joined rooms, spaces
 * left out). The Activity screen lists the same things: every
 * invite, and the mentions, with the unread ones marked and "Mark all as read" for those rooms.
 */
export const hasNewActivity = (
  roomIds: Iterable<string>,
  askingCount: number,
  unread: RoomToUnread
): boolean => askingCount > 0 || mentionedRooms(roomIds, unread).length > 0;

/**
 * Whether a mention row shows as unread: the server has not seen it read, and its room still
 * has unread mentions (reading the room clears both the dot and the row at once).
 */
export const isUnreadMention = (read: boolean, roomMentioned: boolean): boolean =>
  !read && roomMentioned;

/** What a row opens: a notification has this shape, and more. */
export type OpenedMessage = { room_id: string; event: { event_id: string } };

export type MentionKind =
  | { kind: 'thread'; threadRootId: string }
  | { kind: 'reply' }
  | { kind: 'mention' };

/** What a notified event is: a message in a thread, a reply, or a plain mention. */
export const mentionKind = (content: Record<string, unknown>): MentionKind => {
  const threadRootId = getThreadRootId(content);
  if (threadRootId) return { kind: 'thread', threadRootId };
  const relation = content['m.relates_to'] as { 'm.in_reply_to'?: unknown } | undefined;
  if (relation && typeof relation === 'object' && relation['m.in_reply_to']) {
    return { kind: 'reply' };
  }
  return { kind: 'mention' };
};

/** The parts of a raw event (as `/notifications` returns it) an excerpt reads. */
export type RawPreviewEvent = {
  type: string;
  sender: string;
  content: Record<string, unknown>;
  unsigned?: { redacted_because?: unknown };
};

const RAW_KINDS: Record<string, PreviewInput['kind']> = {
  'm.text': 'text',
  'm.notice': 'notice',
  'm.emote': 'emote',
  'm.image': 'image',
  'm.video': 'video',
  'm.audio': 'audio',
  'm.file': 'file',
};

/**
 * The preview input of a raw event, or `'deleted'` for a redacted one. Encrypted events stay
 * encrypted here: the screen uses the room's decrypted copy when it has one. Reply fallbacks
 * are dropped so the excerpt starts with what was said.
 */
export const rawPreviewInput = (
  event: RawPreviewEvent,
  senderName: string,
  ownUserId: string
): PreviewInput | 'deleted' => {
  if (event.unsigned?.redacted_because) return 'deleted';
  const base = { senderId: event.sender, senderName, ownUserId, isDirect: false };
  if (event.type === 'm.room.encrypted') return { ...base, kind: 'encrypted' };
  if (isPollStartType(event.type)) {
    return { ...base, kind: 'text', body: messagePreviewText(event.content) };
  }
  const { body, msgtype } = event.content;
  const text = typeof body === 'string' ? trimReplyFromBody(body) : undefined;
  if (event.type !== 'm.room.message') return { ...base, kind: 'other', body: text };
  const kind = (typeof msgtype === 'string' && RAW_KINDS[msgtype]) || 'other';
  return { ...base, kind, body: text, voiceMs: voiceLength(event.content) };
};

/** Newest invites first; an invite without a known time goes on top. */
export const sortInvites = <T extends { inviteTs?: number }>(invites: readonly T[]): T[] =>
  [...invites].sort(
    (a, b) => (b.inviteTs ?? Number.POSITIVE_INFINITY) - (a.inviteTs ?? Number.POSITIVE_INFINITY)
  );

/** Whether a notification mentions you: its push rule set the highlight tweak. */
export const isHighlight = ({ actions }: { actions: readonly unknown[] }): boolean =>
  actions.some((action) => {
    const tweak = action as { set_tweak?: unknown; value?: unknown } | string | null;
    return (
      typeof tweak === 'object' &&
      tweak !== null &&
      tweak.set_tweak === 'highlight' &&
      tweak.value !== false
    );
  });

export type UpdateItem =
  | { kind: 'mention'; eventId: string }
  | { kind: 'update'; eventId: string; count: number };

type UpdateSource = {
  room_id: string;
  ts: number;
  actions: readonly unknown[];
  event: { event_id: string; content: Record<string, unknown> };
};

/**
 * The rows under "Updates", from notifications in newest-first order. Mentions keep their own
 * row; the other messages of a room (or of one thread) on the same day fold into the newest
 * one, with their number, so a busy room takes one row. `skip` holds what "Needs you" lists.
 */
export const activityUpdates = (
  notifications: readonly UpdateSource[],
  skip: ReadonlySet<string>
): UpdateItem[] => {
  const items: UpdateItem[] = [];
  const folded = new Map<string, UpdateItem & { kind: 'update' }>();
  notifications.forEach((notification) => {
    const eventId = notification.event.event_id;
    if (skip.has(eventId)) return;
    if (isHighlight(notification)) {
      items.push({ kind: 'mention', eventId });
      return;
    }
    const thread = getThreadRootId(notification.event.content) ?? '';
    const day = new Date(notification.ts).toDateString();
    const key = [notification.room_id, thread, day].join('|');
    const known = folded.get(key);
    if (known) {
      known.count += 1;
      return;
    }
    const item = { kind: 'update' as const, eventId, count: 1 };
    folded.set(key, item);
    items.push(item);
  });
  return items;
};

export type ActivityItem =
  | { kind: 'section'; section: 'needs_you' | 'updates' }
  /** "Nothing needs you", over a list that still has updates. */
  | { kind: 'clear' }
  | { kind: 'request'; key: string }
  | { kind: 'invite'; roomId: string; spam?: true }
  | { kind: 'spam'; count: number; open: boolean }
  | { kind: 'reminder'; key: string; upcoming?: true }
  | { kind: 'upcoming'; count: number; open: boolean }
  | UpdateItem;

export type ActivityGroups = {
  /** Reminders of your own that are due. */
  reminders?: readonly string[];
  /** Reminders to come, behind one collapsed row. */
  upcoming?: { keys: readonly string[]; open: boolean };
  /** People asking to join a room where you may let them in. */
  requests?: readonly string[];
  /** Rooms you are invited to, likely spam left out. */
  invites: readonly string[];
  /** Mentions and replies you have not read. */
  mentions: readonly string[];
  updates: readonly UpdateItem[];
  /** Likely spam invites, behind one collapsed row. */
  spam?: { roomIds: readonly string[]; open: boolean };
};

/**
 * The rows a filter shows: "Needs you" (due reminders, which you asked to see now; requests to
 * join and invites, since someone waits for an answer; then unread mentions), then "Updates".
 * Invites alone need no labels. Likely spam never needs you, nor do reminders to come: each is
 * one row after the group, with what it holds under it once opened. Reminders show under "All".
 */
export const activityItems = (
  filter: ActivityFilter,
  { reminders = [], upcoming, requests = [], invites, mentions, updates, spam }: ActivityGroups
): ActivityItem[] => {
  const needs: ActivityItem[] = [];
  if (filter === 'all') reminders.forEach((key) => needs.push({ kind: 'reminder', key }));
  if (filter !== 'mentions') {
    requests.forEach((key) => needs.push({ kind: 'request', key }));
    invites.forEach((roomId) => needs.push({ kind: 'invite', roomId }));
  }
  if (filter !== 'invites') {
    mentions.forEach((eventId) => needs.push({ kind: 'mention', eventId }));
  }
  const suspects: ActivityItem[] = [];
  if (filter !== 'mentions' && spam && spam.roomIds.length > 0) {
    suspects.push({ kind: 'spam', count: spam.roomIds.length, open: spam.open });
    if (spam.open) {
      spam.roomIds.forEach((roomId) => suspects.push({ kind: 'invite', roomId, spam: true }));
    }
  }
  if (filter === 'invites') return [...needs, ...suspects];

  const waiting: ActivityItem[] = [];
  if (filter === 'all' && upcoming && upcoming.keys.length > 0) {
    waiting.push({ kind: 'upcoming', count: upcoming.keys.length, open: upcoming.open });
    if (upcoming.open) {
      upcoming.keys.forEach((key) => waiting.push({ kind: 'reminder', key, upcoming: true }));
    }
  }
  const later = updates.length > 0;
  if (needs.length > 0) needs.unshift({ kind: 'section', section: 'needs_you' });
  else if (later || waiting.length > 0)
    needs.push({ kind: 'section', section: 'needs_you' }, { kind: 'clear' });
  if (later) suspects.push({ kind: 'section', section: 'updates' }, ...updates);
  return [...needs, ...waiting, ...suspects];
};

type NotificationLike = { event: { event_id: string }; read: boolean };

/**
 * A refreshed page of notifications that keeps what did not change: the previous array when
 * nothing did, else the previous object for each unchanged notification, so memoized rows
 * skip the refresh.
 */
export const stableNotifications = <T extends NotificationLike>(
  prev: readonly T[],
  next: readonly T[]
): T[] => {
  const known = new Map(prev.map((item) => [item.event.event_id, item]));
  const result = next.map((item) => {
    const old = known.get(item.event.event_id);
    return old && old.read === item.read ? old : item;
  });
  const same = result.length === prev.length && result.every((item, index) => item === prev[index]);
  return same ? (prev as T[]) : result;
};

type InviteAction = 'accept' | 'decline';

const FAILURE_KEYS: Record<InviteAction, string> = {
  accept: 'Phone.activity.error_accept',
  decline: 'Phone.activity.error_decline',
};

/**
 * Plain words for a failed accept or decline: never the server's own text. A failure with no
 * HTTP status never reached the server.
 */
export const inviteFailureKey = (error: unknown, action: InviteAction): string => {
  const { errcode, httpStatus } = (error ?? {}) as { errcode?: unknown; httpStatus?: unknown };
  if (typeof httpStatus !== 'number') return 'Phone.activity.error_network';
  if (errcode === 'M_LIMIT_EXCEEDED' || httpStatus === 429) return 'Phone.activity.error_rate';
  if (action === 'accept' && (errcode === 'M_FORBIDDEN' || httpStatus === 403)) {
    return 'Phone.activity.error_forbidden';
  }
  if (errcode === 'M_NOT_FOUND' || httpStatus === 404) return 'Phone.activity.error_gone';
  return FAILURE_KEYS[action];
};
