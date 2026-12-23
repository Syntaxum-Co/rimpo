import type { CalendarDate } from './taskContent';

const DAY_MS = 24 * 60 * 60 * 1000;
const pad = (value: number) => `${value}`.padStart(2, '0');

/** The day it is where the reader is. */
export const calendarDay = (ts: number): CalendarDate => {
  const date = new Date(ts);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** When a day starts where the reader is. */
export const dayStartOf = (day: CalendarDate): number => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date).getTime();
};

// Calendar days are counted in UTC, where every day has 24 hours.
const utc = (day: CalendarDate) => Date.parse(`${day}T00:00:00Z`);

export const addDays = (day: CalendarDate, days: number): CalendarDate =>
  new Date(utc(day) + days * DAY_MS).toISOString().slice(0, 10);

export const daysBetween = (from: CalendarDate, to: CalendarDate): number =>
  Math.round((utc(to) - utc(from)) / DAY_MS);

/** The Monday after a day: "next week" for a plan. */
export const nextMonday = (day: CalendarDate): CalendarDate =>
  addDays(day, 7 - ((new Date(utc(day)).getUTCDay() + 6) % 7));

/** A day in the reader's language; the year only when it isn't this one. */
export const formatDay = (
  day: CalendarDate,
  language: string,
  today: CalendarDate,
  length: 'short' | 'long' = 'short'
): string =>
  new Intl.DateTimeFormat(language, {
    timeZone: 'UTC',
    weekday: length,
    day: 'numeric',
    month: length,
    ...((length === 'long' || day.slice(0, 4) !== today.slice(0, 4)) && { year: 'numeric' }),
  }).format(utc(day));

export const TASK_GROUPS = ['overdue', 'today', 'week', 'later', 'none'] as const;
export type TaskGroup = typeof TASK_GROUPS[number];

/** `week` is the seven days after today. */
export const taskGroup = (due: CalendarDate | undefined, today: CalendarDate): TaskGroup => {
  if (!due) return 'none';
  const days = daysBetween(today, due);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  return days <= 7 ? 'week' : 'later';
};
