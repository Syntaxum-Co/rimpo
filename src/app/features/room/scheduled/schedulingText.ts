import type { TFunction } from 'i18next';
import type { ScheduleFailure } from './scheduler';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "30 days", in the largest unit that fits, rounded down. */
export const formatLimit = (ms: number, language: string): string => {
  let [unit, size] = ['second', 1000];
  if (ms >= DAY) [unit, size] = ['day', DAY];
  else if (ms >= HOUR) [unit, size] = ['hour', HOUR];
  else if (ms >= MINUTE) [unit, size] = ['minute', MINUTE];
  return new Intl.NumberFormat(language, { style: 'unit', unit, unitDisplay: 'long' }).format(
    Math.floor(ms / size)
  );
};

/** What to tell when a message could not be scheduled or changed. */
export const failureText = (t: TFunction, failure: ScheduleFailure): string =>
  t(`Room.schedule.error_${failure}`);
