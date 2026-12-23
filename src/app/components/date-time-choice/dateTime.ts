export type PresetId = 'in_one_hour' | 'this_evening' | 'tomorrow_morning' | 'monday_morning';
export type Preset = { id: PresetId; ts: number };

export const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const EVENING_HOUR = 18;
const MORNING_HOUR = 9;
const MONDAY = 1;

/** Midnight of a day in the person's time zone, `days` after the one `ts` falls in. */
export const dayStart = (ts: number, days = 0): Date => {
  const date = new Date(ts);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
};

/** A time of day on the day of `ts`. Built from the calendar, so clock changes don't move it. */
export const atTime = (ts: number, hour: number, minute = 0): number => {
  const date = new Date(ts);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute).getTime();
};

const nextMinute = (ts: number): number => Math.ceil(ts / MINUTE_MS) * MINUTE_MS;

/** Suggested times after `now`, soonest first, leaving out what is past `max`. */
export const getPresets = (now: number, max = Infinity): Preset[] => {
  const presets: Preset[] = [{ id: 'in_one_hour', ts: nextMinute(now + HOUR_MS) }];
  const evening = atTime(now, EVENING_HOUR);
  // Close to the evening it would say the same as "in 1 hour".
  if (evening - now > HOUR_MS) presets.push({ id: 'this_evening', ts: evening });
  const tomorrow = dayStart(now, 1);
  presets.push({ id: 'tomorrow_morning', ts: atTime(tomorrow.getTime(), MORNING_HOUR) });
  const daysToMonday = (MONDAY - new Date(now).getDay() + 7) % 7 || 7;
  if (daysToMonday > 1) {
    presets.push({
      id: 'monday_morning',
      ts: atTime(dayStart(now, daysToMonday).getTime(), MORNING_HOUR),
    });
  }
  return presets.filter(({ ts }) => ts <= max);
};

/** The days of the month `ts` falls in, after the empty cells before its first day. */
export const monthCells = (ts: number, weekStart: number): Array<Date | undefined> => {
  const date = new Date(ts);
  const year = date.getFullYear();
  const month = date.getMonth();
  const blanks = (new Date(year, month, 1).getDay() - weekStart + 7) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  return [
    ...Array<undefined>(blanks).fill(undefined),
    ...Array.from({ length: days }, (_, index) => new Date(year, month, index + 1)),
  ];
};

export const addMonths = (ts: number, months: number): number => {
  const date = new Date(ts);
  return new Date(date.getFullYear(), date.getMonth() + months, 1).getTime();
};

const upperFirst = (text: string, language: string): string =>
  text.charAt(0).toLocaleUpperCase(language) + text.slice(1);

/** "Tomorrow, 09:00", or "Thu, 24 Dec, 09:00" further away, in the person's time zone. */
export const formatWhen = (
  ts: number,
  language: string,
  hour24Clock: boolean,
  now = Date.now()
): string => {
  const time = new Intl.DateTimeFormat(language, {
    hour: hour24Clock ? '2-digit' : 'numeric',
    minute: '2-digit',
    hourCycle: hour24Clock ? 'h23' : 'h12',
  }).format(ts);
  const days = [0, 1].find((offset) => {
    const day = dayStart(now, offset).getTime();
    return dayStart(ts).getTime() === day;
  });
  const day =
    days !== undefined
      ? new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(days, 'day')
      : new Intl.DateTimeFormat(language, {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: new Date(ts).getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric',
        }).format(ts);
  return `${upperFirst(day, language)}, ${time}`;
};
