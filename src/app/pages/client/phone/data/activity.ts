import type { RoomToUnread } from '../../../../../types/matrix/room';
import { trimReplyFromBody } from '../../../../utils/room';
import { getThreadRootId } from '../../inbox/notificationTimeline';
import { isRoomMentioned } from './conversations';
import type { PreviewInput } from './preview';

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
 * The Activity tab's coral dot: a pending invite, or an unread mention in one of these rooms
 * (the joined rooms, spaces left out). The Activity screen lists the same things: every
 * invite, and the mentions, with the unread ones marked and "Mark all as read" for those rooms.
 */
export const hasNewActivity = (
  roomIds: Iterable<string>,
  inviteCount: number,
  unread: RoomToUnread
): boolean => inviteCount > 0 || mentionedRooms(roomIds, unread).length > 0;

/**
 * Whether a mention row shows as unread: the server has not seen it read, and its room still
 * has unread mentions (reading the room clears both the dot and the row at once).
 */
export const isUnreadMention = (read: boolean, roomMentioned: boolean): boolean =>
  !read && roomMentioned;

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
  const { body, msgtype } = event.content;
  const text = typeof body === 'string' ? trimReplyFromBody(body) : undefined;
  if (event.type !== 'm.room.message') return { ...base, kind: 'other', body: text };
  const kind = (typeof msgtype === 'string' && RAW_KINDS[msgtype]) || 'other';
  return { ...base, kind, body: text };
};

/** Newest invites first; an invite without a known time goes on top. */
export const sortInvites = <T extends { inviteTs?: number }>(invites: readonly T[]): T[] =>
  [...invites].sort(
    (a, b) => (b.inviteTs ?? Number.POSITIVE_INFINITY) - (a.inviteTs ?? Number.POSITIVE_INFINITY)
  );

export type ActivityItem =
  | { kind: 'section'; section: 'invites' | 'mentions' }
  | { kind: 'invite'; roomId: string }
  | { kind: 'mention'; eventId: string };

/**
 * The rows a chip shows. "All" puts invites first, since they wait on you, and labels the two
 * groups only when both are there.
 */
export const activityItems = (
  filter: ActivityFilter,
  inviteRoomIds: readonly string[],
  mentionEventIds: readonly string[]
): ActivityItem[] => {
  const invites: ActivityItem[] =
    filter === 'mentions' ? [] : inviteRoomIds.map((roomId) => ({ kind: 'invite', roomId }));
  const mentions: ActivityItem[] =
    filter === 'invites' ? [] : mentionEventIds.map((eventId) => ({ kind: 'mention', eventId }));
  if (invites.length > 0 && mentions.length > 0) {
    return [
      { kind: 'section', section: 'invites' },
      ...invites,
      { kind: 'section', section: 'mentions' },
      ...mentions,
    ];
  }
  return [...invites, ...mentions];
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
