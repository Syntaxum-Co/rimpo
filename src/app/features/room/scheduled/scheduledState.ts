import { atom } from 'jotai';
import type { ScheduledMessage, SchedulingSupport, StoppedMessage } from './scheduledList';

export const schedulingSupportAtom = atom<SchedulingSupport>({ state: 'checking' });

/** What the server holds for the signed-in person, in all rooms. */
export const scheduledMessagesAtom = atom<ScheduledMessage[]>([]);

/**
 * The texts of rooms without encryption survive a reload, as drafts do (see draftStorage). In a
 * room that is encrypted by now they stay in memory. Signing out clears localStorage.
 */
const STORAGE_KEY = 'rimpo.unscheduledMessages';

const readStored = (): StoppedMessage[] => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!stored || stored.userId !== localStorage.getItem('cinny_user_id')) return [];
    return Array.isArray(stored.items)
      ? stored.items.filter(
          (item: StoppedMessage) =>
            typeof item?.id === 'string' &&
            typeof item.roomId === 'string' &&
            typeof item.replaces === 'string' &&
            typeof item.content?.body === 'string'
        )
      : [];
  } catch {
    return [];
  }
};

const writeStored = (items: StoppedMessage[]) => {
  const userId = localStorage.getItem('cinny_user_id');
  const kept = items.filter(({ reason }) => reason !== 'encrypted');
  try {
    if (kept.length === 0 || !userId) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify({ userId, items: kept }));
  } catch {
    // Storage is full or blocked: the text still lives in memory.
  }
};

const stoppedBaseAtom = atom<StoppedMessage[] | undefined>(undefined);
export const stoppedMessagesAtom = atom(
  (get): StoppedMessage[] => get(stoppedBaseAtom) ?? readStored(),
  (get, set, update: (items: StoppedMessage[]) => StoppedMessage[]) => {
    const before = get(stoppedMessagesAtom);
    const next = update(before);
    if (next === before) return;
    set(stoppedBaseAtom, next);
    writeStored(next);
  }
);

/** Stopped texts whose second step is still running: nothing to say about them yet. */
export const replacingAtom = atom<ReadonlySet<string>>(new Set<string>());
