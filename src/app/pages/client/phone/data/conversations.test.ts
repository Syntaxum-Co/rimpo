import { describe, expect, it } from 'vitest';
import {
  ConversationFilter,
  countUnreadRooms,
  filterConversations,
  formatConversationTime,
  isRoomUnread,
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

describe('unreadCountOf', () => {
  const unreadMap = new Map([
    ['!busy', { total: 3, highlight: 1, from: null }],
    ['!mention', { total: 0, highlight: 1, from: null }],
    ['!read', { total: 0, highlight: 0, from: null }],
  ]);

  it.each([
    ['!busy', 3, true],
    ['!mention', 1, true],
    ['!read', 0, false],
    ['!unknown', 0, false],
  ])('%s has %d unread', (id, count, isUnread) => {
    expect(unreadCountOf(unreadMap, id)).toBe(count);
    expect(isRoomUnread(unreadMap, id)).toBe(isUnread);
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
