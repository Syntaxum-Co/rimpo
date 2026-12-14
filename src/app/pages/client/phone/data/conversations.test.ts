import { describe, expect, it } from 'vitest';
import {
  ConversationFilter,
  countUnreadRooms,
  filterConversations,
  formatConversationTime,
  isRoomMentioned,
  isRoomUnread,
  roomListReady,
  sectionConversations,
  tabBadges,
  unreadChipBadge,
  unreadCountOf,
} from './conversations';

const directs = new Set(['!dm1', '!dm2']);
const unread = new Set(['!dm2', '!room1']);
const facts = {
  isDirect: (id: string) => directs.has(id),
  isUnread: (id: string) => unread.has(id),
};
const rooms = ['!room1', '!dm1', '!room2', '!dm2'];

describe('filterConversations', () => {
  it.each<[ConversationFilter, string[]]>([
    ['all', ['!room1', '!dm1', '!room2', '!dm2']],
    ['unread', ['!room1', '!dm2']],
    ['people', ['!dm1', '!dm2']],
    ['rooms', ['!room1', '!room2']],
  ])('%s keeps %o in order', (filter, expected) => {
    expect(filterConversations(rooms, filter, facts)).toEqual(expected);
  });
});

describe('countUnreadRooms', () => {
  it('counts unread rooms once each', () => {
    expect(countUnreadRooms(['!room1', '!room1', '!dm2', '!dm1'], facts.isUnread)).toBe(2);
  });

  it('is zero for no rooms', () => {
    expect(countUnreadRooms([], facts.isUnread)).toBe(0);
  });
});

describe('sectionConversations', () => {
  const favorites = new Set(['!room2', '!dm2']);
  const isFavorite = (id: string) => favorites.has(id);

  it('lists favorites under Pinned, then the rest under Recent, each in order', () => {
    expect(sectionConversations(rooms, isFavorite)).toEqual([
      { kind: 'section', section: 'pinned' },
      { kind: 'room', roomId: '!room2' },
      { kind: 'room', roomId: '!dm2' },
      { kind: 'section', section: 'recent' },
      { kind: 'room', roomId: '!room1' },
      { kind: 'room', roomId: '!dm1' },
    ]);
  });

  it('has no section labels without favorites', () => {
    expect(sectionConversations(rooms, () => false)).toEqual(
      rooms.map((roomId) => ({ kind: 'room', roomId }))
    );
  });

  it('has no Recent label when every room is a favorite', () => {
    expect(sectionConversations(['!a'], () => true)).toEqual([
      { kind: 'section', section: 'pinned' },
      { kind: 'room', roomId: '!a' },
    ]);
  });
});

describe('unreadChipBadge', () => {
  const unreadMap = new Map([
    ['!plain', { total: 2, highlight: 0, from: null }],
    ['!mention', { total: 1, highlight: 1, from: null }],
  ]);
  // '!read' is not in the map: the client drops a room once it is read.

  it('counts unread rooms and stays mint without mentions', () => {
    expect(unreadChipBadge(['!plain', '!read'], unreadMap)).toEqual({ count: 1, mention: false });
  });

  it('turns coral when one of the rooms mentions you', () => {
    expect(unreadChipBadge(['!plain', '!mention', '!read'], unreadMap)).toEqual({
      count: 2,
      mention: true,
    });
  });

  it('is empty when everything is read', () => {
    expect(unreadChipBadge(['!read'], unreadMap)).toEqual({ count: 0, mention: false });
  });
});

describe('unreadCountOf', () => {
  // The client lists a room as soon as it has unread messages. Messages the server does not
  // count (an agent's notices, say) leave it listed with no count.
  const unreadMap = new Map([
    ['!busy', { total: 3, highlight: 1, from: null }],
    ['!mention', { total: 0, highlight: 1, from: null }],
    ['!quiet', { total: 0, highlight: 0, from: null }],
  ]);

  it.each([
    ['!busy', 3, true],
    ['!mention', 1, true],
    ['!quiet', 0, true],
    ['!unknown', 0, false],
  ])('%s has %d unread', (id, count, isUnread) => {
    expect(unreadCountOf(unreadMap, id)).toBe(count);
    expect(isRoomUnread(unreadMap, id)).toBe(isUnread);
  });

  it('counts a room with only uncounted messages on the Unread chip', () => {
    expect(unreadChipBadge(['!quiet', '!unknown'], unreadMap)).toEqual({
      count: 1,
      mention: false,
    });
  });

  it.each([
    ['!busy', true],
    ['!mention', true],
    ['!quiet', false],
    ['!unknown', false],
  ])('%s mentions you: %s', (id, mentioned) => {
    expect(isRoomMentioned(unreadMap, id)).toBe(mentioned);
  });
});

describe('formatConversationTime', () => {
  const now = new Date(2026, 11, 2, 15, 30).getTime();
  const at = (...args: [number, number, number, number?, number?]) =>
    new Date(args[0], args[1], args[2], args[3] ?? 9, args[4] ?? 5).getTime();

  it('shows the clock time today', () => {
    expect(formatConversationTime(at(2026, 11, 2, 9, 5), now, 'en-US')).toBe('9:05 AM');
  });

  it('says Yesterday for the day before, even late at night', () => {
    expect(formatConversationTime(at(2026, 11, 1, 23, 59), now, 'en-US')).toBe('Yesterday');
    expect(formatConversationTime(at(2026, 11, 1, 8, 0), now, 'pt-BR', 'Ontem')).toBe('Ontem');
  });

  it('shows the weekday within the last week', () => {
    expect(formatConversationTime(at(2026, 10, 27), now, 'en-US')).toBe('Fri');
  });

  it('shows the date after a week, with the year only for other years', () => {
    expect(formatConversationTime(at(2026, 10, 25), now, 'en-US')).toBe('Nov 25');
    expect(formatConversationTime(at(2025, 11, 31), now, 'en-US')).toBe('Dec 31, 2025');
  });

  it('treats a timestamp from the future (clock skew) as today', () => {
    expect(formatConversationTime(at(2026, 11, 2, 16, 0), now, 'en-US')).toBe('4:00 PM');
  });
});

describe('roomListReady', () => {
  it('waits while the client has joined rooms the list does not hold yet', () => {
    expect(roomListReady(0, 27)).toBe(false);
  });

  it('is ready once the list holds rooms, or when there are none to hold', () => {
    expect(roomListReady(27, 27)).toBe(true);
    expect(roomListReady(26, 27)).toBe(true);
    expect(roomListReady(0, 0)).toBe(true);
  });
});

describe('tabBadges', () => {
  // 27 unread rooms, all outside the selected entry, as on the device: the Chats badge must
  // agree with the list, which shows only the selected entry.
  const others = Array.from({ length: 27 }, (_, i) => `!other${i}`);
  const unreadMap = new Map(
    [...others, '!dm'].map((roomId) => [roomId, { total: 1, highlight: 0, from: null }])
  );

  it('counts only the rooms the Chats list can show for the selected entry', () => {
    expect(tabBadges({ entryRooms: [], directRooms: ['!dm'], unread: unreadMap })).toEqual({
      chats: 0,
      direct: 1,
    });
    expect(
      tabBadges({ entryRooms: others.slice(0, 3), directRooms: [], unread: unreadMap })
    ).toEqual({ chats: 3, direct: 0 });
  });

  it('counts nothing while the list is not ready', () => {
    expect(
      tabBadges({ entryRooms: others, directRooms: ['!dm'], unread: unreadMap, ready: false })
    ).toEqual({ chats: 0, direct: 0 });
  });
});
