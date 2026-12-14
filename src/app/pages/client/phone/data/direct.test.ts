import { describe, expect, it } from 'vitest';
import { directRoomIds } from './direct';

describe('directRoomIds', () => {
  const directs = new Set(['!dm-old', '!dm-new', '!dm-left', '!dm-in-space']);
  const active: Record<string, number> = { '!dm-old': 10, '!dm-new': 30, '!dm-in-space': 20 };

  it('lists every joined direct-message room, newest activity first', () => {
    const joined = ['!room', '!dm-old', '!dm-in-space', '!dm-new'];
    expect(directRoomIds(joined, directs, (id) => active[id] ?? 0)).toEqual([
      '!dm-new',
      '!dm-in-space',
      '!dm-old',
    ]);
  });

  it('is empty without direct messages', () => {
    expect(directRoomIds(['!room'], directs, () => 0)).toEqual([]);
  });
});
