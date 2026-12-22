import type { Reminder } from './reminderList';

const HOUR_MS = 60 * 60 * 1000;
const MORNING = 9;
const AFTERNOON = 14;
const EVENING = 19;
/** A part of today is offered only while it is at least this far away. */
const LEAD_MS = HOUR_MS;

export type ReminderPreset = {
  key: 'in_hour' | 'this_morning' | 'this_afternoon' | 'tonight' | 'tomorrow' | 'monday';
  ts: number;
};

/** `hour` o'clock, `days` after the day of `now`, where the person is. */
const atHour = (now: Date, days: number, hour: number): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour).getTime();

/** The offered times, soonest first. Times of day are local ones, across a clock change too. */
export const reminderPresets = (nowTs: number): ReminderPreset[] => {
  const now = new Date(nowTs);
  const today: ReminderPreset[] = [
    { key: 'this_morning' as const, ts: atHour(now, 0, MORNING) },
    { key: 'this_afternoon' as const, ts: atHour(now, 0, AFTERNOON) },
    { key: 'tonight' as const, ts: atHour(now, 0, EVENING) },
  ].filter(({ ts }) => ts - nowTs > LEAD_MS);
  const presets: ReminderPreset[] = [
    { key: 'in_hour', ts: nowTs + HOUR_MS },
    ...today.slice(0, 2),
    { key: 'tomorrow', ts: atHour(now, 1, MORNING) },
  ];
  // On a Sunday, tomorrow morning is Monday morning.
  const toMonday = (8 - now.getDay()) % 7 || 7;
  if (toMonday > 1) presets.push({ key: 'monday', ts: atHour(now, toMonday, MORNING) });
  return presets;
};

const pad = (value: number) => String(value).padStart(2, '0');

/** A time as the date and time fields hold it, where the person is. */
export const toFields = (ts: number): { date: string; time: string } => {
  const at = new Date(ts);
  return {
    date: `${String(at.getFullYear()).padStart(4, '0')}-${pad(at.getMonth() + 1)}-${pad(
      at.getDate()
    )}`,
    time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
  };
};

/**
 * The instant the two fields name; undefined until both are complete and real. A time the clock
 * skips (the start of summer time) becomes the one after the change, and one it repeats the first.
 */
export const fromFields = (date: string, time: string): number | undefined => {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const clock = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(time.trim());
  if (!day || !clock) return undefined;
  const [year, month, dayOfMonth] = day.slice(1).map(Number);
  const [hour, minute] = clock.slice(1).map(Number);
  if (hour > 23 || minute > 59) return undefined;
  const at = new Date(year, month - 1, dayOfMonth, hour, minute);
  if (at.getMonth() !== month - 1 || at.getDate() !== dayOfMonth) return undefined;
  return at.getTime();
};

/** What the fields start with: the next full hour. */
export const nextFullHour = (nowTs: number): number => {
  const now = new Date(nowTs);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1).getTime();
};

const dayNumber = (ts: number): number => {
  const at = new Date(ts);
  return Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / (24 * HOUR_MS);
};

/** A day as a date: "Jan 12". */
export const reminderDate = (ts: number, nowTs: number, locale: string): string => {
  const at = new Date(ts);
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: at.getFullYear() === new Date(nowTs).getFullYear() ? undefined : 'numeric',
  }).format(at);
};

/** The day of a reminder in words: "today", "tomorrow", "Friday", "Jan 12". */
export const reminderDay = (ts: number, nowTs: number, locale: string): string => {
  const days = dayNumber(ts) - dayNumber(nowTs);
  if (Math.abs(days) <= 1) {
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(days, 'day');
  }
  if (days > 0 && days < 7) {
    return new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(new Date(ts));
  }
  return reminderDate(ts, nowTs, locale);
};

/** Due ones, the latest first, and those to come, the soonest first. */
export const splitReminders = (
  reminders: readonly Reminder[],
  nowTs: number
): { due: Reminder[]; upcoming: Reminder[] } => ({
  due: reminders.filter(({ due_ts: ts }) => ts <= nowTs).sort((a, b) => b.due_ts - a.due_ts),
  upcoming: reminders.filter(({ due_ts: ts }) => ts > nowTs).sort((a, b) => a.due_ts - b.due_ts),
});

/**
 * Timers stop while a computer sleeps and can't wait longer than 24 days, so the clock is read
 * at least this often while a reminder is to come.
 */
const MAX_WAIT_MS = 60 * 1000;

/** How long until the clock has to be read again; undefined with nothing to come. */
export const nextCheckIn = (reminders: readonly Reminder[], nowTs: number): number | undefined => {
  const [next] = splitReminders(reminders, nowTs).upcoming;
  return next && Math.min(next.due_ts - nowTs, MAX_WAIT_MS);
};
