import { describe, expect, it } from 'vitest';
import { CONTINUE_ROWS, NEEDS_YOU_ROWS, startRooms } from './startRooms';

describe('startRooms', () => {
  it('puts the rooms that mention you apart, keeping their order', () => {
    const mentions = new Set(['b', 'd']);
    expect(startRooms(['a', 'b', 'c', 'd'], (id) => mentions.has(id))).toEqual({
      needsYou: ['b', 'd'],
      more: false,
      recent: ['a', 'c'],
    });
  });

  it('cuts both lists and says when some mentions were left out', () => {
    const ids = Array.from({ length: 30 }, (_, index) => index);
    const lists = startRooms(ids.map(String), (id) => Number(id) < NEEDS_YOU_ROWS + 1);
    expect(lists.needsYou).toHaveLength(NEEDS_YOU_ROWS);
    expect(lists.more).toBe(true);
    expect(lists.recent).toHaveLength(CONTINUE_ROWS);
    expect(lists.recent[0]).toBe(String(NEEDS_YOU_ROWS + 1));
  });
});
