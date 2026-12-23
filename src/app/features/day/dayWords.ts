import type { TFunction } from 'i18next';
import type { CalendarDate } from '../tasks/taskContent';
import { addDays, calendarDay, dayStartOf, formatDay } from '../tasks/taskDates';

const MINUTE = 60_000;

/** "45 min", "3 h", "3 h 30". */
export const durationWords = (t: TFunction, ms: number): string => {
  const minutes = Math.max(0, Math.round(ms / MINUTE));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return t('Day.duration.minutes', { m });
  return m === 0 ? t('Day.duration.hours', { h }) : t('Day.duration.both', { h, m });
};

/** "Thursday, December 24", the title of a day. */
export const dayTitle = (language: string, day: CalendarDate): string => {
  const text = new Intl.DateTimeFormat(language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(dayStartOf(day));
  return text.charAt(0).toLocaleUpperCase(language) + text.slice(1);
};

/** When a page last changed: the time today, then the day. */
export const changedWords = (
  t: TFunction,
  language: string,
  ts: number,
  now: number,
  time: (ts: number) => string
): string => {
  const today = calendarDay(now);
  const day = calendarDay(ts);
  if (day === today) return time(ts);
  if (day === addDays(today, -1)) return t('Room.timeline.yesterday');
  return new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
  }).format(ts);
};

/** A deadline in a row: "Today", "Tomorrow", "Yesterday" or the day. */
export const dueWords = (
  t: TFunction,
  language: string,
  due: CalendarDate,
  now: number
): string => {
  const today = calendarDay(now);
  if (due === today) return t('Tasks.today');
  if (due === addDays(today, 1)) return t('Tasks.tomorrow');
  if (due === addDays(today, -1)) return t('Room.timeline.yesterday');
  return formatDay(due, language, today);
};
