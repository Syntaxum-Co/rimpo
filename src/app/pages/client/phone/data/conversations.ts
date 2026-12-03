import type { RoomToUnread } from '../../../../../types/matrix/room';

export type ConversationFilter = 'all' | 'unread' | 'people' | 'rooms';

export const CONVERSATION_FILTERS: ReadonlyArray<{ key: ConversationFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'people', label: 'People' },
  { key: 'rooms', label: 'Rooms' },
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

/** Unread messages in a room (mentions count even when the total lags). 0 when read or muted. */
export const unreadCountOf = (unread: RoomToUnread, roomId: string): number => {
  const info = unread.get(roomId);
  return info ? Math.max(info.total, info.highlight) : 0;
};

export const isRoomUnread = (unread: RoomToUnread, roomId: string): boolean =>
  unreadCountOf(unread, roomId) > 0;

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
 * The time on a conversation row: the clock time today, "Yesterday", the weekday within the
 * last week, else the date (with the year when it is not this year).
 */
export const formatConversationTime = (timestamp: number, now: number, locale?: string): string => {
  const date = new Date(timestamp);
  const today = new Date(now);
  const days = Math.round((startOfDay(today) - startOfDay(date)) / DAY_MS);
  if (days <= 0) {
    return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(date);
  }
  if (days === 1) return 'Yesterday';
  if (days < 7) return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
  const sameYear = date.getFullYear() === today.getFullYear();
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  }).format(date);
};
