import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Reminder } from './reminderList';
import {
  nextCheckIn,
  nextFullHour,
  reminderDay,
  reminderPresets,
  splitReminders,
} from './reminderTimes';

const HOUR = 60 * 60 * 1000;
const zone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'America/New_York';
});
afterAll(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

const at = (text: string) => new Date(text).getTime();
const pad = (value: number) => String(value).padStart(2, '0');
const local = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};
const offered = (now: string) =>
  reminderPresets(at(now)).map(({ key, ts }) => `${key} ${local(ts)}`);

describe('the offered times', () => {
  it('drops the parts of today that are over or about to start', () => {
    // A Tuesday.
    expect(offered('2026-12-22T10:15')).toEqual([
      'in_hour 2026-12-22 11:15',
      'this_afternoon 2026-12-22 14:00',
      'tonight 2026-12-22 19:00',
      'tomorrow 2026-12-23 09:00',
      'monday 2026-12-28 09:00',
    ]);
    expect(offered('2026-12-22T13:30')[1]).toBe('tonight 2026-12-22 19:00');
    expect(offered('2026-12-22T21:00')).toHaveLength(3);
  });

  it('offers the morning that is about to come after midnight', () => {
    expect(offered('2026-12-22T01:00').slice(1, 4)).toEqual([
      'this_morning 2026-12-22 09:00',
      'this_afternoon 2026-12-22 14:00',
      'tomorrow 2026-12-23 09:00',
    ]);
  });

  it('names Monday once on a Sunday, and the next one on a Monday', () => {
    expect(offered('2026-12-27T20:00').map((line) => line.split(' ')[0])).toEqual([
      'in_hour',
      'tomorrow',
    ]);
    expect(offered('2026-12-28T20:00')).toContain('monday 2027-01-04 09:00');
  });

  it('stays at 9 in the morning across a clock change', () => {
    // The clocks go forward on 14 March 2027 in New York: tomorrow is 23 hours long.
    const now = at('2027-03-13T09:00');
    const tomorrow = reminderPresets(now).find(({ key }) => key === 'tomorrow');
    expect(local(tomorrow?.ts ?? 0)).toBe('2027-03-14 09:00');
    expect((tomorrow?.ts ?? 0) - now).toBe(23 * HOUR);
  });
});

describe('a date and time of one’s own', () => {
  it('starts at the next full hour', () => {
    expect(local(nextFullHour(at('2026-12-31T23:20')))).toBe('2027-01-01 00:00');
  });
});

describe('the day in words', () => {
  it('is relative when near and a date when not', () => {
    const now = at('2026-12-22T23:30');
    expect(reminderDay(at('2026-12-22T23:50'), now, 'en')).toBe('today');
    expect(reminderDay(at('2026-12-23T00:10'), now, 'pt-BR')).toBe('amanhã');
    expect(reminderDay(at('2026-12-21T09:00'), now, 'en')).toBe('yesterday');
    expect(reminderDay(at('2026-12-28T09:00'), now, 'en')).toBe('Monday');
    expect(reminderDay(at('2026-12-29T09:00'), now, 'en')).toBe('Dec 29');
    expect(reminderDay(at('2027-01-05T09:00'), now, 'en')).toBe('Jan 5, 2027');
    expect(reminderDay(at('2026-12-18T09:00'), now, 'en')).toBe('Dec 18');
  });
});

describe('watching the clock', () => {
  const due = (ts: number): Reminder => ({
    room_id: '!r:x',
    event_id: `$${ts}`,
    due_ts: ts,
    created_ts: 1,
  });

  it('splits by what is due, each nearest first', () => {
    const { due: past, upcoming } = splitReminders([due(5), due(30), due(10), due(20)], 10);
    expect(past.map((item) => item.due_ts)).toEqual([10, 5]);
    expect(upcoming.map((item) => item.due_ts)).toEqual([20, 30]);
  });

  it('waits exactly for a near one, and never longer than a timer or a sleep allows', () => {
    expect(nextCheckIn([due(5), due(1500)], 1000)).toBe(500);
    expect(nextCheckIn([due(400 * 24 * HOUR)], 0)).toBe(60_000);
    expect(nextCheckIn([due(5)], 1000)).toBeUndefined();
  });
});
