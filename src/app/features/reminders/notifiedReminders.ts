import { Reminder, reminderKey } from './reminderList';

const STORAGE_PREFIX = 'rimpo.remindersNotified.';
/** Just after a start, one that was due no longer ago than this still notifies. */
const START_GRACE_MS = 10 * 60 * 1000;

const readKeys = (storage: Storage, name: string): string[] => {
  try {
    const keys = JSON.parse(storage.getItem(name) ?? '[]');
    return Array.isArray(keys) ? keys.filter((key) => typeof key === 'string') : [];
  } catch {
    return [];
  }
};

/**
 * The due reminders this device has yet to notify about, which from now on count as notified: a
 * reload, or another tab, doesn't repeat them. One missed long before the app was opened only
 * shows in Activity.
 */
export const takeUnnotified = (
  storage: Storage,
  userId: string,
  { due, all, startedAt }: { due: readonly Reminder[]; all: readonly Reminder[]; startedAt: number }
): Reminder[] => {
  const name = STORAGE_PREFIX + userId;
  const known = readKeys(storage, name);
  const fresh = due.filter((reminder) => !known.includes(reminderKey(reminder)));
  if (fresh.length === 0) return [];
  // Only what is still in the list is worth remembering.
  const current = new Set(all.map(reminderKey));
  const keys = [...known.filter((key) => current.has(key)), ...fresh.map(reminderKey)];
  try {
    storage.setItem(name, JSON.stringify(keys));
  } catch {
    // Without storage it may notify again after a reload.
  }
  return fresh.filter(({ due_ts: ts }) => ts > startedAt - START_GRACE_MS);
};
