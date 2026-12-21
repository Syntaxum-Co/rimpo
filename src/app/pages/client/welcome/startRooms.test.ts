import { describe, expect, it } from 'vitest';
import { startRooms } from './startRooms';

describe('startRooms', () => {
  it('splits unread rooms from recent ones, keeping their order', () => {
    const unread = new Set(['b', 'd']);
    expect(startRooms(['a', 'b', 'c', 'd'], (id) => unread.has(id))).toEqual({
      unread: ['b', 'd'],
      moreUnread: 0,
      recent: ['a', 'c'],
    });
  });

  it('cuts both lists and says how many unread rooms it left out', () => {
    const ids = Array.from({ length: 10 }, (_, index) => `r${index}`);
    expect(startRooms(ids, (id) => id < 'r5', 3)).toEqual({
      unread: ['r0', 'r1', 'r2'],
      moreUnread: 2,
      recent: ['r5', 'r6', 'r7'],
    });
  });
});
