import type { RoomToUnread } from '../../../../../types/matrix/room';

export type ConversationFilter = 'all' | 'unread' | 'people' | 'rooms';

/** The filter chips, in order, with their translation keys. */
export const CONVERSATION_FILTERS: ReadonlyArray<{ key: ConversationFilter; label: string }> = [
  { key: 'all', label: 'Phone.conversations.filter_all' },
  { key: 'unread', label: 'Phone.conversations.filter_unread' },
  { key: 'people', label: 'Phone.conversations.filter_people' },
  { key: 'rooms', label: 'Phone.conversations.filter_rooms' },
];

type RoomFacts = {
  isDirect: (roomId: string) => boolean;
  isUnread: (roomId: string) => boolean;
};

/** Keeps the rooms a filter chip shows, in their original order. */
export const filterConversations = (
  roomIds: readonly string[],
  filter: ConversationFilter,
  { isDirect, isUnread }: RoomFacts
): string[] =>
  roomIds.filter((id) => {
    if (filter === 'unread') return isUnread(id);
    if (filter === 'people') return isDirect(id);
    if (filter === 'rooms') return !isDirect(id);
    return true;
  });

/**
 * Unread messages in a room that the server counts (mentions count even when the total lags).
 * 0 when read or muted, and also for messages the server does not count, such as notices.
 */
export const unreadCountOf = (unread: RoomToUnread, roomId: string): number => {
  const info = unread.get(roomId);
  return info ? Math.max(info.total, info.highlight) : 0;
};

/**
 * The room has unread messages. The client lists a room once it has any, counted or not, and
 * drops it when it is read or muted; a room with no count shows a dot, as on desktop.
 */
export const isRoomUnread = (unread: RoomToUnread, roomId: string): boolean => unread.has(roomId);

/** The room has unread messages that mention you (or match a keyword). */
export const isRoomMentioned = (unread: RoomToUnread, roomId: string): boolean =>
  (unread.get(roomId)?.highlight ?? 0) > 0;

/**
 * The count on the Unread chip: unread rooms among these. It is coral only when one of them
 * mentions you; otherwise it is mint like any unread count.
 */
export const unreadChipBadge = (
  roomIds: Iterable<string>,
  unread: RoomToUnread
): { count: number; mention: boolean } => {
  let count = 0;
  let mention = false;
  new Set(roomIds).forEach((id) => {
    if (!isRoomUnread(unread, id)) return;
    count += 1;
    if (isRoomMentioned(unread, id)) mention = true;
  });
  return { count, mention };
};

export type ConversationItem =
  | { kind: 'section'; section: 'pinned' | 'recent' }
  | { kind: 'room'; roomId: string };

/**
 * The list's items: with favorites, they come first under "Pinned" and the others follow
 * under "Recent"; without favorites there are no labels. Order is kept within each group.
 */
export const sectionConversations = (
  roomIds: readonly string[],
  isFavorite: (roomId: string) => boolean
): ConversationItem[] => {
  const pinned = roomIds.filter(isFavorite);
  const toItem = (roomId: string): ConversationItem => ({ kind: 'room', roomId });
  if (pinned.length === 0) return roomIds.map(toItem);
  const recent = roomIds.filter((id) => !isFavorite(id));
  const items: ConversationItem[] = [{ kind: 'section', section: 'pinned' }, ...pinned.map(toItem)];
  if (recent.length > 0) items.push({ kind: 'section', section: 'recent' }, ...recent.map(toItem));
  return items;
};

/** How many of these rooms have unread messages (each room counts once). */
export const countUnreadRooms = (
  roomIds: Iterable<string>,
  isUnread: (roomId: string) => boolean
): number => {
  let count = 0;
  new Set(roomIds).forEach((id) => {
    if (isUnread(id)) count += 1;
  });
  return count;
};

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/**
 * The time on a conversation row: the clock time today, "Yesterday" (or its translation), the
 * weekday within the last week, else the date (with the year when it is not this year).
 */
export const formatConversationTime = (
  timestamp: number,
  now: number,
  locale?: string,
  yesterday = 'Yesterday'
): string => {
  const date = new Date(timestamp);
  const today = new Date(now);
  const days = Math.round((startOfDay(today) - startOfDay(date)) / DAY_MS);
  if (days <= 0) {
    return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(date);
  }
  if (days === 1) return yesterday;
  if (days < 7) return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
  const sameYear = date.getFullYear() === today.getFullYear();
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  }).format(date);
};

/**
 * The room list holds the client's rooms. The lists are bound to the client by effects that run
 * after the first render, so for a moment the client has joined rooms the list does not hold;
 * screens show skeleton rows then, not their empty state.
 */
export const roomListReady = (listed: number, joined: number): boolean =>
  listed > 0 || joined === 0;

/**
 * The bottom bar's counts: unread rooms among those the Chats list shows for the selected entry,
 * and among direct messages. Each tab's count agrees with its list; nothing counts until the
 * room list is ready.
 */
export const tabBadges = ({
  entryRooms,
  directRooms,
  unread,
  ready = true,
}: {
  entryRooms: Iterable<string>;
  directRooms: Iterable<string>;
  unread: RoomToUnread;
  ready?: boolean;
}): { chats: number; direct: number } => {
  if (!ready) return { chats: 0, direct: 0 };
  const isUnread = (roomId: string) => isRoomUnread(unread, roomId);
  return {
    chats: countUnreadRooms(entryRooms, isUnread),
    direct: countUnreadRooms(directRooms, isUnread),
  };
};
