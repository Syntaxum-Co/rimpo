import type { TFunction } from 'i18next';
import type { Room } from 'matrix-js-sdk';
import { getMxIdLocalPart } from '../../utils/matrix';
import { getMemberDisplayName } from '../../utils/room';
import type { CalendarDate, Task, TaskChange, TaskWords } from './taskContent';
import { addDays, calendarDay, formatDay } from './taskDates';

export const ownerName = (room: Room, userId: string): string =>
  getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId;

// The day is written out: whoever reads it may do so on another day, or in another year.
const dueLine = (t: TFunction, language: string, due: CalendarDate | null) =>
  due
    ? t('Tasks.body.due', { date: formatDay(due, language, due, 'long') })
    : t('Tasks.body.no_due');

/** What a new task says in any Matrix app. */
export const taskWords = (t: TFunction, language: string, room: Room, task: Task): TaskWords => {
  const name = ownerName(room, task.owner);
  return {
    lines: [
      t('Tasks.body.task', { title: task.title }),
      t('Tasks.body.owner', { name }),
      ...(task.due ? [dueLine(t, language, task.due)] : []),
    ],
    ownerName: name,
  };
};

export const taskChangeWords = (
  t: TFunction,
  language: string,
  room: Room,
  title: string,
  change: TaskChange
): TaskWords => {
  if (change.done !== undefined) {
    return { lines: [t(change.done ? 'Tasks.body.done' : 'Tasks.body.reopened', { title })] };
  }
  const name = change.owner && ownerName(room, change.owner);
  return {
    lines: [
      t('Tasks.body.changed', { title }),
      ...(name ? [t('Tasks.body.owner', { name })] : []),
      ...(change.due !== undefined ? [dueLine(t, language, change.due)] : []),
    ],
    ownerName: name || undefined,
  };
};

/** A date on a card or in a row: "Today", "Tomorrow", or the day. */
export const dayLabel = (
  t: TFunction,
  language: string,
  due: CalendarDate,
  now: number
): string => {
  const today = calendarDay(now);
  if (due === today) return t('Tasks.today');
  if (due === addDays(today, 1)) return t('Tasks.tomorrow');
  return formatDay(due, language, today);
};
