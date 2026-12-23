import { describe, expect, it } from 'vitest';
import {
  AccountListError,
  APPOINTMENTS,
  changeList,
  holdsListChange,
  NOTE_PAGES,
  parseList,
  TASK_SLOTS,
} from './accountList';

const NOW = 1_800_000_000_000;
const slot = (id: number, start = NOW + id * 1000) => ({
  room_id: '!r:x',
  event_id: `$${id}`,
  start_ts: start,
  end_ts: start + 3_600_000,
});

describe('account lists', () => {
  it('reads only whole entries, once each', () => {
    const items = [slot(1), slot(1), { ...slot(2), end_ts: 5 }, { event_id: '$3' }, null, 'x'];
    expect(parseList(TASK_SLOTS, { version: 1, items })).toEqual([slot(1)]);
    expect(parseList(TASK_SLOTS, { version: 2, items: [slot(1)] })).toEqual([]);
    expect(parseList(TASK_SLOTS, undefined)).toEqual([]);
  });

  it('keeps IDs and times only', () => {
    const titled = { ...slot(1), title: 'Dentist' } as ReturnType<typeof slot>;
    const { items } = changeList(APPOINTMENTS, undefined, { set: titled }, NOW);
    expect(items).toEqual([slot(1)]);
  });

  it('replaces and removes an entry', () => {
    const one = changeList(TASK_SLOTS, undefined, { set: slot(1) }, NOW);
    const moved = changeList(TASK_SLOTS, one, { set: slot(1, NOW + 9_000_000) }, NOW);
    expect(moved.items).toEqual([slot(1, NOW + 9_000_000)]);
    expect(changeList(TASK_SLOTS, moved, { remove: slot(1) }, NOW).items).toEqual([]);
  });

  it('makes room by dropping what is over the longest, and nothing else', () => {
    const over = slot(500, NOW - 90_000_000);
    const items = [over, ...Array.from({ length: 99 }, (_, i) => slot(i))];
    const next = changeList(TASK_SLOTS, { version: 1, items }, { set: slot(900) }, NOW).items;
    expect(next).toHaveLength(100);
    expect(next.some(({ event_id: id }) => id === over.event_id)).toBe(false);
    expect(() =>
      changeList(TASK_SLOTS, { version: 1, items: next }, { set: slot(901) }, NOW)
    ).toThrow(AccountListError);
  });

  it('never drops a page', () => {
    const items = Array.from({ length: 100 }, (_, i) => ({ room_id: '!r:x', event_id: `$${i}` }));
    expect(() =>
      changeList(
        NOTE_PAGES,
        { version: 1, items },
        { set: { room_id: '!r:x', event_id: '$n' } },
        NOW
      )
    ).toThrow(AccountListError);
  });

  it('leaves a list from a newer version alone', () => {
    expect(() => changeList(TASK_SLOTS, { version: 2 }, { set: slot(1) }, NOW)).toThrow(
      AccountListError
    );
  });

  it('stays under the size of an event with the longest IDs', () => {
    const id = (sigil: string, i: number) => `${sigil}${`${i}`.padStart(254, 'x')}`;
    const items = Array.from({ length: 100 }, (_, i) => ({
      room_id: id('!', i),
      event_id: id('$', i),
      start_ts: 8.64e15 - 1,
      end_ts: 8.64e15,
    }));
    expect(JSON.stringify({ version: 1, items }).length).toBeLessThan(64_000);
  });

  it('knows whether a change is there', () => {
    const content = { version: 1, items: [slot(1)] };
    expect(holdsListChange(TASK_SLOTS, content, { set: slot(1) })).toBe(true);
    expect(holdsListChange(TASK_SLOTS, content, { remove: slot(1) })).toBe(false);
    expect(holdsListChange(TASK_SLOTS, content, { remove: slot(2) })).toBe(true);
  });
});
