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

const FAILURE_KEYS: Record<ScheduleFailure, string> = {
  encrypted: 'Room.schedule.error_encrypted',
  off: 'Room.schedule.error_off',
  past: 'Room.schedule.error_past',
  too_late: 'Room.schedule.error_too_late',
  busy: 'Room.schedule.error_busy',
  gone: 'Room.schedule.error_gone',
  failed: 'Room.schedule.error_failed',
};

/** What to tell when a message could not be scheduled or changed. */
export const failureText = (t: TFunction, failure: ScheduleFailure): string =>
  t(FAILURE_KEYS[failure]);
