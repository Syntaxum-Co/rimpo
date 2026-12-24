import { describe, expect, it } from 'vitest';
import { daysIn, groupByDay, isNow, isOver, placeEvents, stepFocus, viewSpan } from './agendaDays';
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

  it('puts whole days before an event that goes on from the night', () => {
    const night = event('night', { start: at(22, 22), end: at(23, 2) });
    const day = event('day', { first_day: '2026-12-23', last_day: '2026-12-23' });
    expect(titles([night, day])).toEqual([['2026-12-23', ['day', 'night']]]);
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

describe('viewSpan and stepFocus', () => {
  it('shows a day, a week from its first day, or whole weeks of a month', () => {
    // A Wednesday; weeks start on Sunday or Monday.
    expect(viewSpan('day', '2026-12-23', 0)).toEqual(['2026-12-23', '2026-12-23']);
    expect(viewSpan('week', '2026-12-23', 0)).toEqual(['2026-12-20', '2026-12-26']);
    expect(viewSpan('week', '2026-12-20', 1)).toEqual(['2026-12-14', '2026-12-20']);
    expect(viewSpan('month', '2026-12-23', 0)).toEqual(['2026-11-29', '2027-01-02']);
    expect(viewSpan('month', '2026-12-23', 1)).toEqual(['2026-11-30', '2027-01-03']);
  });

  it('never needs more than six weeks', () => {
    const lengths = Array.from({ length: 48 }, (_, month) => {
      const focus = new Date(Date.UTC(2026, month, 15)).toISOString().slice(0, 10);
      return daysIn(viewSpan('month', focus, month % 7)).length;
    });
    expect(Math.max(...lengths)).toBe(42);
    expect(lengths.every((length) => length % 7 === 0)).toBe(true);
  });

  it('goes on and back, over the end of a year and of short months', () => {
    expect(stepFocus('day', '2026-12-31', 1)).toBe('2027-01-01');
    expect(stepFocus('week', '2027-01-02', -1)).toBe('2026-12-26');
    expect(stepFocus('month', '2027-01-31', 1)).toBe('2027-02-01');
    expect(stepFocus('month', '2027-01-31', -1)).toBe('2026-12-01');
  });
});

describe('placeEvents', () => {
  const place = (...times: [number, number][]) =>
    placeEvents(
      groupByDay(
        times.map(([from, to]) => event(`${from}`, { start: at(23, from), end: at(23, to) })),
        days
      )[0].events
    ).placed.map(({ top, height, lane, lanes }) => [top / 60, height / 60, lane, lanes]);

  it('gives events apart the whole width, and those at once a part each', () => {
    expect(place([9, 10], [10, 11])).toEqual([
      [9, 1, 0, 1],
      [10, 1, 0, 1],
    ]);
    // The third is after the second, in its lane, and still beside the first.
    expect(place([9, 12], [9, 10], [10, 11], [13, 14])).toEqual([
      [9, 3, 0, 2],
      [9, 1, 1, 2],
      [10, 1, 1, 2],
      [13, 1, 0, 1],
    ]);
  });

  it('draws the parts of a night on their days, and whole days apart', () => {
    const night = event('night', { start: at(23, 22), end: at(24, 2) });
    const trip = event('trip', { first_day: '2026-12-23', last_day: '2026-12-23' });
    const [first, second] = groupByDay([night, trip], days).map((day) => placeEvents(day.events));
    expect(first.placed[0]).toMatchObject({ top: 22 * 60, height: 2 * 60 });
    expect(first.whole.map(({ event: { title } }) => title)).toEqual(['trip']);
    expect(second.placed[0]).toMatchObject({ top: 0, height: 2 * 60 });
  });

  it('keeps a short event readable and inside the day', () => {
    const start = new Date(2026, 11, 23, 23, 50).toISOString();
    const late = event('late', { start, end: new Date(2026, 11, 23, 23, 55).toISOString() });
    expect(placeEvents(groupByDay([late], days)[0].events).placed[0]).toMatchObject({
      top: 23.5 * 60,
      height: 30,
    });
  });
});
