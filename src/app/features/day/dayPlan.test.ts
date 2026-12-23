import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../calendar/calendarApi';
import type { EventOnDay } from '../calendar/agendaDays';
import { planDay } from './dayPlan';

const at = (hour: number, minute = 0) => new Date(2026, 11, 24, hour, minute).getTime();
const event = (title: string, from?: number, to?: number, more: Partial<CalendarEvent> = {}) =>
  ({
    event: { title, place: '', free: false, tentative: false, ...more } as CalendarEvent,
    ...(from !== undefined && { from }),
    ...(to !== undefined && { to }),
  } as EventOnDay);

const shape = (events: EventOnDay[], now: number) =>
  planDay(events, now).rows.map((row) =>
    row.kind === 'gap'
      ? `free ${new Date(row.from).getHours()}:${new Date(row.from).getMinutes()}-${new Date(
          row.to
        ).getHours()}`
      : `${row.next ? '*' : ''}${row.item.event.title}`
  );

describe('planDay', () => {
  it('folds what is over, marks what is next and offers the time between', () => {
    const events = [
      event('stand-up', at(9), at(9, 30)),
      event('review', at(10), at(11)),
      event('lunch', at(15), at(16)),
    ];
    expect(shape(events, at(9, 42))).toEqual(['*review', 'free 11:0-15', 'lunch', 'free 16:0-18']);
    const plan = planDay(events, at(9, 42));
    expect(plan.earlier.map(({ event: { title } }) => title)).toEqual(['stand-up']);
    expect(plan.longest).toEqual({ from: at(11), to: at(15) });
  });

  it('starts free time now, on a round minute', () => {
    expect(shape([], at(13, 2))).toEqual(['free 13:5-18']);
    expect(shape([], at(17, 30))).toEqual([]);
    expect(shape([], at(21))).toEqual([]);
  });

  it('does not take time for reminders and events marked as free', () => {
    const events = [
      event('reminder', at(14), at(14)),
      event('holiday', at(13), at(15), { free: true }),
    ];
    expect(shape(events, at(12))).toEqual(['free 12:0-18', 'holiday', 'reminder']);
  });

  it('keeps what is going on, and counts overlaps once', () => {
    const events = [event('long', at(9), at(12)), event('short', at(10), at(11))];
    expect(shape(events, at(10, 30))).toEqual(['*long', 'short', 'free 12:0-18']);
  });

  it('shows what is about to start before what is going on', () => {
    const events = [event('long', at(9), at(12)), event('soon', at(11), at(11, 30))];
    expect(shape(events, at(10, 30))[1]).toBe('*soon');
  });

  it('keeps whole days apart, and parts of long events inside today', () => {
    const plan = planDay(
      [event('holiday'), event('since yesterday', undefined, at(10)), event('to tomorrow', at(17))],
      at(9)
    );
    expect(plan.whole).toHaveLength(1);
    expect(plan.rows.map((row) => (row.kind === 'item' ? row.item.event.title : 'gap'))).toEqual([
      'since yesterday',
      'gap',
      'to tomorrow',
    ]);
  });
});
