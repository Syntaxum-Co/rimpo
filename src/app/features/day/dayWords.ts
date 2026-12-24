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

/** Whether long dates have no room beside a few buttons: a small screen, or large text. */
export const isNarrow = (): boolean =>
  window.innerWidth < 22 * parseFloat(getComputedStyle(document.documentElement).fontSize);

/** A name that starts a line on its own; many languages write months and days in lowercase. */
export const capitalized = (language: string, text: string): string =>
  text.charAt(0).toLocaleUpperCase(language) + text.slice(1);

/** "Thursday, December 24", the title of a day, or "Thu, Dec 24" where there is little room. */
export const dayTitle = (
  language: string,
  day: CalendarDate,
  length: 'long' | 'short' = 'long'
): string => {
  const text = new Intl.DateTimeFormat(language, {
    weekday: length,
    day: 'numeric',
    month: length,
  }).format(dayStartOf(day));
  return capitalized(language, text);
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
