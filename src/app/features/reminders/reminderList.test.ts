import { describe, expect, it } from 'vitest';
import {
  holdsChange,
  MAX_REMINDERS,
  parseReminders,
  Reminder,
  RemindersError,
  updateReminders,
} from './reminderList';

const reminder = (id: string, due = 2000): Reminder => ({
  room_id: '!r:x',
  event_id: `$${id}`,
  due_ts: due,
  created_ts: 1000,
});
const set = (content: unknown, item: Reminder) =>
  updateReminders(content, { type: 'set', reminder: item });

describe('reminders in account data', () => {
  it('keeps one per message, and changes its time', () => {
    const content = set(set(set(undefined, reminder('a')), reminder('b')), reminder('a', 3000));
    expect(content).toEqual({ version: 1, items: [reminder('b'), reminder('a', 3000)] });
  });

  it('stores IDs and times, never text', () => {
    const extra = { ...reminder('a'), body: 'secret' };
    expect(set(undefined, extra).items).toEqual([reminder('a')]);
  });

  it('refuses one more than it can hold, and still changes those it has', () => {
    const items = Array.from({ length: MAX_REMINDERS }, (_, i) => reminder(`${i}`));
    const content = { version: 1, items };
    expect(() => set(content, reminder('new'))).toThrow(new RemindersError('full'));
    expect(set(content, reminder('0', 5)).items).toHaveLength(MAX_REMINDERS);
  });

  it('stays under the 64 KB of an event with the longest IDs', () => {
    const items = Array.from({ length: MAX_REMINDERS }, (_, i) => ({
      room_id: `!${'r'.repeat(254)}`,
      event_id: `$${String(i).padStart(254, 'e')}`,
      due_ts: 8.64e15,
      created_ts: 8.64e15,
    }));
    expect(parseReminders({ version: 1, items })).toHaveLength(MAX_REMINDERS);
    expect(JSON.stringify({ version: 1, items }).length).toBeLessThan(63_000);
  });

  it('skips malformed entries', () => {
    expect(parseReminders(null)).toEqual([]);
    expect(parseReminders({ version: 1, items: 'x' })).toEqual([]);
    const bad = [
      null,
      'x',
      { ...reminder('a'), room_id: 1 },
      { ...reminder('a'), event_id: 'a' },
      { ...reminder('a'), due_ts: '2000' },
      { ...reminder('a'), due_ts: Number.NaN },
      { ...reminder('a'), due_ts: 1e300 },
      { ...reminder('a'), due_ts: -1 },
      { ...reminder('a'), event_id: `$${'x'.repeat(300)}` },
    ];
    const items = [
      ...bad,
      reminder('ok'),
      reminder('ok', 9),
      { ...reminder('b'), created_ts: 'x' },
    ];
    expect(parseReminders({ version: 1, items })).toEqual([
      reminder('ok'),
      { ...reminder('b'), created_ts: 2000 },
    ]);
  });

  it('never overwrites a newer format', () => {
    const content = { version: 2, items: [reminder('a')] };
    expect(parseReminders(content)).toEqual([]);
    expect(() => set(content, reminder('b'))).toThrow(new RemindersError('outdated'));
    expect(() => updateReminders(content, { type: 'remove', reminder: reminder('a') })).toThrow(
      new RemindersError('outdated')
    );
  });

  it('leaves one that another device postponed when the old time is marked done', () => {
    const content = { version: 1, items: [reminder('a', 9000)] };
    const change = { type: 'remove' as const, reminder: reminder('a', 2000) };
    expect(updateReminders(content, change).items).toEqual([reminder('a', 9000)]);
    expect(holdsChange(content, change)).toBe(true);
    expect(holdsChange({ version: 1, items: [reminder('a', 2000)] }, change)).toBe(false);
  });
});
