import { atom } from 'jotai';
import type { Reminder, ReminderTarget } from './reminderList';
import { splitReminders } from './reminderTimes';

/** This account's reminders, kept up to date by `RemindersFeature`. */
export const remindersAtom = atom<readonly Reminder[]>([]);

/** The clock as of the last time a reminder became due, so nothing re-renders in between. */
export const reminderClockAtom = atom(0);

const splitAtom = atom((get) => splitReminders(get(remindersAtom), get(reminderClockAtom)));
/** Waiting for the person, in Activity. */
export const dueRemindersAtom = atom((get) => get(splitAtom).due);
export const upcomingRemindersAtom = atom((get) => get(splitAtom).upcoming);

/** The message whose reminder is being chosen; the sheet or dialog is open while set. */
export const remindMessageAtom = atom<ReminderTarget | undefined>(undefined);
