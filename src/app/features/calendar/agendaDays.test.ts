import { describe, expect, it } from 'vitest';
import { agendaDays, groupByDay, isNow, isOver } from './agendaDays';
import type { CalendarEvent } from './calendarApi';

const event = (title: string, rest: Partial<CalendarEvent>): CalendarEvent => ({
  service: 'google',
  title,
  place: '',
  free: false,
  tentative: false,
  ...rest,
});
const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
const days = { first: '2026-12-23', last: '2026-12-29', zone: 'UTC' };
const titles = (events: CalendarEvent[]) =>
  groupByDay(events, days).map(({ day, events: on }) => [day, on.map((e) => e.event.title)]);

describe('agendaDays', () => {
  it('counts today as the first day', () => {
    const { first, last } = agendaDays(new Date(2026, 11, 23, 23, 59).getTime(), 7);
    expect([first, last]).toEqual(['2026-12-23', '2026-12-29']);
  });
});

describe('groupByDay', () => {
  it('always has today, and otherwise only days with something', () => {
    expect(titles([event('a', { start: at(26, 9), end: at(26, 10) })])).toEqual([
      ['2026-12-23', []],
      ['2026-12-26', ['a']],
    ]);
  });

  it('puts whole days first, on each of their days in the range', () => {
    const trip = event('trip', { first_day: '2026-12-20', last_day: '2026-12-24' });
    expect(titles([event('a', { start: at(24, 9), end: at(24, 10) }), trip])).toEqual([
      ['2026-12-23', ['trip']],
      ['2026-12-24', ['trip', 'a']],
    ]);
    const late = event('late', { first_day: '2026-12-29', last_day: '2027-01-05' });
    expect(titles([late]).map(([day]) => day)).toEqual(['2026-12-23', '2026-12-29']);
  });

  it('gives each day only the time that is on it', () => {
    const night = event('night', { start: at(23, 22), end: at(24, 2) });
    const [first, second] = groupByDay([night], days);
    expect(first.events[0]).toEqual({ event: night, from: Date.parse(at(23, 22)) });
    expect(second.events[0]).toEqual({ event: night, to: Date.parse(at(24, 2)) });
  });

  it('keeps an event that ends at midnight on its own day', () => {
    expect(titles([event('party', { start: at(23, 20), end: at(24, 0) })])).toHaveLength(1);
  });
});

describe('isNow and isOver', () => {
  it('follow the clock, never for whole days', () => {
    const now = Date.parse(at(23, 9));
    const meeting = event('a', { start: at(23, 9), end: at(23, 10) });
    expect([isNow(meeting, now), isOver(meeting, now)]).toEqual([true, false]);
    const end = Date.parse(at(23, 10));
    expect([isNow(meeting, end), isOver(meeting, end)]).toEqual([false, true]);
    const day = event('b', { first_day: '2026-12-23', last_day: '2026-12-23' });
    expect([isNow(day, now), isOver(day, now)]).toEqual([false, false]);
  });
});
