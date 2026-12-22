/**
 * Messages a person asked to be reminded of: private account data, so it follows them to every
 * device and nobody else in the room can tell. Account data isn't encrypted, so it holds IDs and
 * times only. The text is read from the room when a reminder is shown.
 */
export const REMINDERS_EVENT = 'com.rimpo.reminders';
const VERSION = 1;
/** Account data is one event of at most 64 KB; this many stay below it with the longest IDs. */
export const MAX_REMINDERS = 100;
const MAX_ID_LENGTH = 255;
/** The last instant a `Date` can hold. */
const MAX_TIME = 8.64e15;

export type ReminderTarget = { room_id: string; event_id: string };
export type Reminder = ReminderTarget & {
  /** When it is due, in milliseconds since 1970. */
  due_ts: number;
  created_ts: number;
};
export type RemindersContent = { version: number; items: Reminder[] };

export type ReminderChange =
  | { type: 'set'; reminder: Reminder }
  /** Names the time too, so a reminder postponed on another device meanwhile stays. */
  | { type: 'remove'; reminder: Reminder };

const isId = (value: unknown, sigil: string): value is string =>
  typeof value === 'string' && value.startsWith(sigil) && value.length <= MAX_ID_LENGTH;

const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= MAX_TIME;

const isSame = (a: ReminderTarget, b: ReminderTarget) =>
  a.room_id === b.room_id && a.event_id === b.event_id;

/** One firing of one reminder: a postponed one gets a new key. */
export const reminderKey = ({ event_id: eventId, due_ts: due }: Reminder): string =>
  `${eventId}|${due}`;

/** Reads the list; other clients and older versions may have written anything. */
export const parseReminders = (content: unknown): Reminder[] => {
  const { version, items } = (content ?? {}) as Partial<RemindersContent>;
  if (version !== VERSION || !Array.isArray(items)) return [];
  const reminders: Reminder[] = [];
  items.forEach((item) => {
    if (reminders.length >= MAX_REMINDERS) return;
    if (!isId(item?.room_id, '!') || !isId(item?.event_id, '$') || !isTime(item?.due_ts)) return;
    if (reminders.some((other) => isSame(other, item))) return;
    reminders.push({
      room_id: item.room_id,
      event_id: item.event_id,
      due_ts: item.due_ts,
      created_ts: isTime(item.created_ts) ? item.created_ts : item.due_ts,
    });
  });
  return reminders;
};

export const findReminder = (
  reminders: readonly Reminder[],
  target: ReminderTarget
): Reminder | undefined => reminders.find((reminder) => isSame(reminder, target));

/** Why a change was refused: no room for one more, or a list this version can't write. */
export class RemindersError extends Error {
  constructor(readonly reason: 'full' | 'outdated') {
    super(`Reminders are ${reason}`);
  }
}

/** The list with one reminder set or removed. Throws rather than dropping another one. */
export const updateReminders = (content: unknown, change: ReminderChange): RemindersContent => {
  const version = (content as Partial<RemindersContent> | null | undefined)?.version;
  // Writing over a list from a newer app version would lose it.
  if (typeof version === 'number' && version > VERSION) throw new RemindersError('outdated');
  const { reminder } = change;
  const reminders = parseReminders(content);
  if (change.type === 'remove') {
    const key = reminderKey(reminder);
    return {
      version: VERSION,
      items: reminders.filter((item) => !isSame(item, reminder) || reminderKey(item) !== key),
    };
  }
  const items = reminders.filter((item) => !isSame(item, reminder));
  if (items.length >= MAX_REMINDERS) throw new RemindersError('full');
  items.push({
    room_id: reminder.room_id,
    event_id: reminder.event_id,
    due_ts: reminder.due_ts,
    created_ts: reminder.created_ts,
  });
  return { version: VERSION, items };
};

/** Whether the change is in the list, or another device has since made its own. */
export const holdsChange = (content: unknown, { type, reminder }: ReminderChange): boolean => {
  const current = findReminder(parseReminders(content), reminder);
  return type === 'set' ? !!current : current?.due_ts !== reminder.due_ts;
};
