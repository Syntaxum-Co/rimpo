import { describe, expect, it } from 'vitest';
import { takeUnnotified } from './notifiedReminders';
import type { Reminder } from './reminderList';

const MINUTE = 60_000;
const NOW = 100 * MINUTE;
const reminder = (id: string, due = NOW): Reminder => ({
  room_id: '!r:x',
  event_id: `$${id}`,
  due_ts: due,
  created_ts: 1,
});
const memory = () => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } as unknown as Storage & { values: Map<string, string> };
};
const take = (storage: Storage, due: Reminder[], startedAt = NOW - MINUTE, user = '@me:x') =>
  takeUnnotified(storage, user, { due, all: due, startedAt });

describe('notifying once on a device', () => {
  it('does not repeat after a reload, and does for a new time or another account', () => {
    const storage = memory();
    expect(take(storage, [reminder('a')])).toEqual([reminder('a')]);
    expect(take(storage, [reminder('a')], NOW + MINUTE)).toEqual([]);
    const postponed = reminder('a', NOW + 5 * MINUTE);
    expect(take(storage, [postponed])).toEqual([postponed]);
    expect(take(storage, [reminder('a')], NOW, '@other:x')).toHaveLength(1);
  });

  it('leaves what was missed long before the start to Activity', () => {
    const storage = memory();
    const old = reminder('old', NOW - 60 * MINUTE);
    const recent = reminder('recent', NOW - 5 * MINUTE);
    expect(take(storage, [old, recent], NOW)).toEqual([recent]);
    // Asleep through it with the app open is not a start.
    expect(take(storage, [reminder('slept', NOW - 60 * MINUTE)], NOW - 90 * MINUTE)).toHaveLength(
      1
    );
  });

  it('forgets reminders that are gone, and survives a broken storage', () => {
    const storage = memory();
    take(storage, [reminder('a')]);
    take(storage, [reminder('b')]);
    expect([...storage.values.values()]).toEqual([JSON.stringify([`$b|${NOW}`])]);
    storage.setItem('rimpo.remindersNotified.@me:x', '{broken');
    expect(take(storage, [reminder('a')])).toHaveLength(1);
  });
});
