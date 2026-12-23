import type { CalendarDate } from '../tasks/taskContent';
import { addDays, calendarDay, daysBetween } from '../tasks/taskDates';
import type { AgendaDays, CalendarEvent } from './calendarApi';

/** How many days are read, today included. The Gateway takes at most 31. */
export const SHORT_AGENDA = 7;
export const LONG_AGENDA = 28;

export const agendaDays = (now: number, count: number): AgendaDays => {
  const first = calendarDay(now);
  return {
    first,
    last: addDays(first, count - 1),
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
};

/** The first and last day an event is on. One that ends at midnight isn't on the next day. */
const eventDays = (event: CalendarEvent): [CalendarDate, CalendarDate] | undefined => {
  if (event.first_day) return [event.first_day, event.last_day ?? event.first_day];
  if (!event.start || !event.end) return undefined;
  const start = Date.parse(event.start);
  return [calendarDay(start), calendarDay(Math.max(start, Date.parse(event.end) - 1))];
};

export type EventOnDay = {
  event: CalendarEvent;
  /** When it starts and ends, if that is on this day. Neither: it takes the whole day. */
  from?: number;
  to?: number;
};
export type AgendaDay = { day: CalendarDate; events: EventOnDay[] };

/** The days with something on them, and today; an event of several days is on each. */
export const groupByDay = (events: CalendarEvent[], { first, last }: AgendaDays): AgendaDay[] => {
  const days = new Map<CalendarDate, EventOnDay[]>([[first, []]]);
  events.forEach((event) => {
    const span = eventDays(event);
    if (!span) return;
    const [starts, ends] = span;
    const until = ends < last ? ends : last;
    let day = starts > first ? starts : first;
    for (let left = daysBetween(day, until); left >= 0; left -= 1) {
      const on = days.get(day) ?? [];
      on.push({
        event,
        ...(event.start && day === starts && { from: Date.parse(event.start) }),
        ...(event.end && day === ends && { to: Date.parse(event.end) }),
      });
      days.set(day, on);
      day = addDays(day, 1);
    }
  });
  const rank = ({ from }: EventOnDay) => from ?? 0;
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, on]) => ({ day, events: on.sort((a, b) => rank(a) - rank(b)) }));
};

/** Whether an event with a time is going on. */
export const isNow = (event: CalendarEvent, now: number): boolean =>
  !!event.start && !!event.end && Date.parse(event.start) <= now && now < Date.parse(event.end);

export const isOver = (event: CalendarEvent, now: number): boolean =>
  !!event.end && Date.parse(event.end) <= now;
