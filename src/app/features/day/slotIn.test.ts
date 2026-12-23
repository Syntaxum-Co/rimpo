import { describe, expect, it } from 'vitest';
import { slotIn } from './slotIn';

const at = (h: number, m = 0) => new Date(2026, 11, 23, h, m).getTime();

describe('slotIn', () => {
  it('takes an hour from the next quarter', () => {
    expect(slotIn({ from: at(12, 5), to: at(15) })).toEqual({ from: at(12, 15), to: at(13, 15) });
    expect(slotIn({ from: at(12), to: at(15) })).toEqual({ from: at(12), to: at(13) });
  });
  it('stays inside short free time', () => {
    expect(slotIn({ from: at(12, 5), to: at(12, 50) })).toEqual({
      from: at(12, 15),
      to: at(12, 50),
    });
  });
});
