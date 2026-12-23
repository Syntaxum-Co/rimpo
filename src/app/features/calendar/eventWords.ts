import type { TFunction } from 'i18next';
import type { IconSrc } from 'folds';
import { Icons } from '../../icons';
import { calendarDay, formatDay } from '../tasks/taskDates';
import type { CalendarEvent } from './calendarApi';

export const formatTime = (ts: number, language: string, hour24Clock: boolean): string =>
  new Intl.DateTimeFormat(language, {
    hour: hour24Clock ? '2-digit' : 'numeric',
    minute: '2-digit',
    hourCycle: hour24Clock ? 'h23' : 'h12',
  }).format(ts);

export const eventTitle = (t: TFunction, event: CalendarEvent): string =>
  event.title || t('Calendar.no_title');

/** What tells apart the things that aren't meetings. */
export const eventIcon = ({ own }: CalendarEvent): IconSrc | undefined => {
  if (own?.kind === 'reminder') return Icons.Alarm;
  if (own?.kind === 'scheduled') return Icons.Schedule;
  if (own?.kind === 'slot') return Icons.Tasks;
  return undefined;
};

/** When an event is, on one line and with its day. */
export const eventWhen = (
  t: TFunction,
  language: string,
  hour24Clock: boolean,
  event: CalendarEvent,
  now: number
): string => {
  if (event.first_day) {
    const first = formatDay(event.first_day, language, calendarDay(now));
    const last = event.last_day ?? event.first_day;
    return last === event.first_day
      ? `${first}, ${t('Calendar.all_day')}`
      : `${first} – ${formatDay(last, language, calendarDay(now))}`;
  }
  if (!event.start || !event.end) return '';
  const start = Date.parse(event.start);
  const format = new Intl.DateTimeFormat(language, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: hour24Clock ? '2-digit' : 'numeric',
    minute: '2-digit',
    hourCycle: hour24Clock ? 'h23' : 'h12',
  }) as Intl.DateTimeFormat & { formatRange: (from: number, to: number) => string };
  // Says each day only once.
  return format.formatRange(start, Math.max(start, Date.parse(event.end)));
};
