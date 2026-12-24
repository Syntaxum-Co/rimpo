import type { CalendarDate } from '../tasks/taskContent';
import { addDays, calendarDay, daysBetween } from '../tasks/taskDates';
import type { AgendaDays, CalendarEvent } from './calendarApi';

/** How many days the list has, today included. The Gateway takes at most 42. */
export const SHORT_AGENDA = 7;
export const LONG_AGENDA = 28;

export const agendaDays = (first: CalendarDate, last: CalendarDate): AgendaDays => ({
  first,
  last,
  zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});

/** Tells an event from the others of its days. */
export const eventKey = ({ own, service, start, first_day: day, title }: CalendarEvent): string => {
  if (!own) return `${service} ${start ?? day} ${title}`;
  if (own.kind === 'scheduled') return `scheduled ${own.id}`;
  return `${own.kind} ${own.ref.event_id} ${start}`;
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

/** The days with something on them, and the first; an event of several days is on each. */
export const groupByDay = (
  events: CalendarEvent[],
  { first, last }: Pick<AgendaDays, 'first' | 'last'>
): AgendaDay[] => {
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
  // Whole days first, then what started before this one.
  const rank = ({ from, to }: EventOnDay) => from ?? (to === undefined ? -1 : 0);
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, on]) => ({ day, events: on.sort((a, b) => rank(a) - rank(b)) }));
};

/** Whether an event with a time is going on. */
export const isNow = (event: CalendarEvent, now: number): boolean =>
  !!event.start && !!event.end && Date.parse(event.start) <= now && now < Date.parse(event.end);

export const isOver = (event: CalendarEvent, now: number): boolean =>
  !!event.end && Date.parse(event.end) <= now;

export const AGENDA_VIEWS = ['list', 'day', 'week', 'month'] as const;
export type AgendaView = typeof AGENDA_VIEWS[number];

const dayOfWeek = (day: CalendarDate) => new Date(`${day}T00:00:00Z`).getUTCDay();
const startOfWeek = (day: CalendarDate, weekStart: number): CalendarDate =>
  addDays(day, -((dayOfWeek(day) - weekStart + 7) % 7));
const startOfMonth = (day: CalendarDate): CalendarDate => `${day.slice(0, 8)}01`;

/** The same place in another month: its first day. */
const addMonths = (day: CalendarDate, months: number): CalendarDate => {
  const [year, month] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 10);
};

/** What a view shows around a day. A month has whole weeks, at most six. */
export const viewSpan = (
  view: Exclude<AgendaView, 'list'>,
  focus: CalendarDate,
  weekStart: number
): [CalendarDate, CalendarDate] => {
  if (view === 'day') return [focus, focus];
  if (view === 'week') {
    const first = startOfWeek(focus, weekStart);
    return [first, addDays(first, 6)];
  }
  const first = startOfWeek(startOfMonth(focus), weekStart);
  const last = addDays(addMonths(focus, 1), -1);
  return [first, addDays(startOfWeek(last, weekStart), 6)];
};

/** The day to look at after going one step on (1) or back (-1). */
export const stepFocus = (
  view: Exclude<AgendaView, 'list'>,
  focus: CalendarDate,
  step: 1 | -1
): CalendarDate => {
  if (view === 'month') return addMonths(focus, step);
  return addDays(focus, step * (view === 'week' ? 7 : 1));
};

export const daysIn = ([first, last]: [CalendarDate, CalendarDate]): CalendarDate[] =>
  Array.from({ length: daysBetween(first, last) + 1 }, (_, index) => addDays(first, index));

const DAY_MINUTES = 24 * 60;
/** Shorter events are drawn this long, or their title would have no room. */
const MIN_DRAWN = 30;
const minuteOf = (ts: number) => new Date(ts).getHours() * 60 + new Date(ts).getMinutes();

export type PlacedEvent = {
  item: EventOnDay;
  /** In minutes from midnight. */
  top: number;
  height: number;
  /** Events at the same time share the width. */
  lane: number;
  lanes: number;
};

/** Puts the events with a time on a day; those that take all of it are apart. */
export const placeEvents = (
  events: EventOnDay[]
): { whole: EventOnDay[]; placed: PlacedEvent[] } => {
  const whole = events.filter(({ from, to }) => from === undefined && to === undefined);
  const placed: PlacedEvent[] = [];
  // Events that touch each other, directly or through others.
  let group: PlacedEvent[] = [];
  let groupEnd = 0;
  const close = () => {
    const lanes = Math.max(0, ...group.map(({ lane }) => lane + 1));
    group.forEach((each) => placed.push({ ...each, lanes }));
    group = [];
  };
  events
    .filter((item) => !whole.includes(item))
    .map((item) => {
      const from = item.from === undefined ? 0 : minuteOf(item.from);
      // Midnight at its end is the end of this day.
      const to = item.to === undefined ? DAY_MINUTES : minuteOf(item.to) || DAY_MINUTES;
      const top = Math.min(from, DAY_MINUTES - MIN_DRAWN);
      return { item, top, height: Math.max(to - top, MIN_DRAWN) };
    })
    .sort((a, b) => a.top - b.top || b.height - a.height)
    .forEach((each) => {
      if (each.top >= groupEnd) close();
      const taken = new Set(
        group.filter(({ top, height }) => top + height > each.top).map(({ lane }) => lane)
      );
      let lane = 0;
      while (taken.has(lane)) lane += 1;
      groupEnd = group.length ? Math.max(groupEnd, each.top + each.height) : each.top + each.height;
      group.push({ ...each, lane, lanes: 1 });
    });
  close();
  return { whole, placed };
};
