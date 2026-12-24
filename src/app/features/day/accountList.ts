import { ClientEvent, MatrixClient, MatrixError, MatrixEvent, Method } from 'matrix-js-sdk';

/*
 * Small lists in private account data, which follow the person to every device. Account data
 * isn't encrypted, so these hold IDs and times only; the contract is docs/my-day.md.
 */
const VERSION = 1;
const ATTEMPTS = 3;
const MAX_ID_LENGTH = 255;
/** The last instant a `Date` can hold. */
const MAX_TIME = 8.64e15;

export type EventRef = { room_id: string; event_id: string };
/** Something with a time, `end_ts` after `start_ts`. */
export type TimedRef = EventRef & { start_ts: number; end_ts: number };

export type AccountList<T extends EventRef> = {
  /** The account data event it is kept in. */
  type: string;
  /** Account data is one event of at most 64 KB; this many stay below it with the longest IDs. */
  max: number;
  parse: (item: unknown) => T | undefined;
  /** When a full list may drop an entry to make room: the one with the smallest value. */
  expired?: (item: T, now: number) => number | undefined;
};

const isId = (value: unknown, sigil: string): value is string =>
  typeof value === 'string' && value.startsWith(sigil) && value.length <= MAX_ID_LENGTH;
const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= MAX_TIME;

const parseRef = (item: unknown): EventRef | undefined => {
  const { room_id: roomId, event_id: eventId } = (item ?? {}) as Partial<EventRef>;
  return isId(roomId, '!') && isId(eventId, '$')
    ? { room_id: roomId, event_id: eventId }
    : undefined;
};

const parseTimedRef = (item: unknown): TimedRef | undefined => {
  const ref = parseRef(item);
  const { start_ts: start, end_ts: end } = (item ?? {}) as Partial<TimedRef>;
  if (!ref || !isTime(start) || !isTime(end) || end <= start) return undefined;
  return { ...ref, start_ts: start, end_ts: end };
};

const overSince = ({ end_ts: end }: TimedRef, now: number) => (end < now ? end : undefined);

/** Time kept for a task. The task itself stays in its room. */
export const TASK_SLOTS: AccountList<TimedRef> = {
  type: 'com.rimpo.task_slots',
  max: 100,
  parse: parseTimedRef,
  expired: overSince,
};

/** The person's own appointments. What each one is about is an encrypted message in Notes. */
export const APPOINTMENTS: AccountList<TimedRef> = {
  type: 'com.rimpo.appointments',
  max: 100,
  parse: parseTimedRef,
  expired: overSince,
};

/** The person's pages, each an encrypted message in Notes. */
export const NOTE_PAGES: AccountList<EventRef> = {
  type: 'com.rimpo.note_pages',
  max: 100,
  parse: parseRef,
};

const isSame = (a: EventRef, b: EventRef) => a.room_id === b.room_id && a.event_id === b.event_id;

/** Reads a list; other clients and older versions may have written anything. */
export const parseList = <T extends EventRef>(list: AccountList<T>, content: unknown): T[] => {
  const { version, items } = (content ?? {}) as { version?: unknown; items?: unknown };
  if (version !== VERSION || !Array.isArray(items)) return [];
  const found: T[] = [];
  items.forEach((raw) => {
    const item = list.parse(raw);
    if (!item || found.length >= list.max || found.some((other) => isSame(other, item))) return;
    found.push(item);
  });
  return found;
};

export type ListChange<T extends EventRef> = { set: T } | { remove: EventRef };

/** Why a change was refused: no room for one more, or a list this version can't write. */
export class AccountListError extends Error {
  constructor(readonly reason: 'full' | 'outdated') {
    super(`The list is ${reason}`);
  }
}

/** The list with one entry set or removed. Throws rather than dropping one still in use. */
export const changeList = <T extends EventRef>(
  list: AccountList<T>,
  content: unknown,
  change: ListChange<T>,
  now: number
): { version: number; items: T[] } => {
  const version = (content as { version?: unknown } | null | undefined)?.version;
  // Writing over a list from a newer app version would lose it.
  if (typeof version === 'number' && version > VERSION) throw new AccountListError('outdated');
  const target = 'set' in change ? change.set : change.remove;
  const items = parseList(list, content).filter((item) => !isSame(item, target));
  if ('remove' in change) return { version: VERSION, items };
  const item = list.parse(change.set);
  if (!item) throw new Error('Not an entry of this list');
  if (items.length >= list.max) {
    const [oldest] = items
      .flatMap((each) => {
        const since = list.expired?.(each, now);
        return since === undefined ? [] : [{ each, since }];
      })
      .sort((a, b) => a.since - b.since);
    if (!oldest) throw new AccountListError('full');
    items.splice(items.indexOf(oldest.each), 1);
  }
  return { version: VERSION, items: [...items, item] };
};

/** Whether the change is in the list, or another device has since made its own. */
export const holdsListChange = <T extends EventRef>(
  list: AccountList<T>,
  content: unknown,
  change: ListChange<T>
): boolean => {
  const target = 'set' in change ? change.set : change.remove;
  return parseList(list, content).some((item) => isSame(item, target)) === 'set' in change;
};

type Waiting = {
  list: AccountList<EventRef>;
  change: ListChange<EventRef>;
  /** When the server took it. */
  writtenAt?: number;
};
type WaitingChanges = { items: Waiting[]; version: number; listeners: Set<() => void> };

/** After this long, a list without the change is another device's word and not an older one. */
const SYNC_MS = 60_000;

/** Whether a synced list is no older than the change. */
const isSettled = ({ list, change, writtenAt }: Waiting, content: unknown, now: number) => {
  if (writtenAt === undefined) return false;
  if (now - writtenAt > SYNC_MS) return true;
  if ('remove' in change) return holdsListChange(list, content, change);
  const wanted = JSON.stringify(list.parse(change.set));
  return parseList(list, content).some((item) => JSON.stringify(item) === wanted);
};

const LISTS = new Set([TASK_SLOTS.type, APPOINTMENTS.type, NOTE_PAGES.type]);

const announce = (waiting: WaitingChanges) => {
  // eslint-disable-next-line no-param-reassign
  waiting.version += 1;
  waiting.listeners.forEach((listener) => listener());
};

// What this device changed and sync hasn't brought back, so that it shows at once.
const waitingChanges = new WeakMap<MatrixClient, WaitingChanges>();
const waitingOf = (mx: MatrixClient): WaitingChanges => {
  const known = waitingChanges.get(mx);
  if (known) return known;
  const waiting: WaitingChanges = { items: [], version: 0, listeners: new Set() };
  waitingChanges.set(mx, waiting);
  mx.on(ClientEvent.AccountData, (event: MatrixEvent) => {
    const now = Date.now();
    waiting.items = waiting.items.filter(
      (each) => each.list.type !== event.getType() || !isSettled(each, event.getContent(), now)
    );
    if (LISTS.has(event.getType())) announce(waiting);
  });
  return waiting;
};
const setWaiting = (mx: MatrixClient, items: Waiting[]) => {
  const waiting = waitingOf(mx);
  waiting.items = items;
  announce(waiting);
};

/** Tells of changes made here and of the ones sync brings. */
export const watchListChanges = (mx: MatrixClient, listener: () => void): (() => void) => {
  const { listeners } = waitingOf(mx);
  listeners.add(listener);
  return () => listeners.delete(listener);
};
/** Another number after each change, also one from before anybody watched. */
export const listChangesVersion = (mx: MatrixClient): number => waitingOf(mx).version;

/** The list as this device knows it, with its own changes that are still on their way. */
export const currentList = <T extends EventRef>(mx: MatrixClient, list: AccountList<T>): T[] => {
  const synced = parseList(list, mx.getAccountData(list.type as any)?.getContent());
  return waitingOf(mx)
    .items.filter((each) => each.list.type === list.type)
    .reduce((items, { change }) => {
      const target = 'set' in change ? change.set : change.remove;
      const others = items.filter((item) => !isSame(item, target));
      const item = 'set' in change && list.parse(change.set);
      return item ? [...others, item] : others;
    }, synced);
};

/** The list as the server has it now, which another device may just have changed. */
const readFromServer = async (mx: MatrixClient, type: string): Promise<unknown> => {
  const user = encodeURIComponent(mx.getSafeUserId());
  try {
    return await mx.http.authedRequest(Method.Get, `/user/${user}/account_data/${type}`);
  } catch (error) {
    if (error instanceof MatrixError && error.errcode === 'M_NOT_FOUND') return undefined;
    throw error;
  }
};

// Each write replaces a whole list, so they go one after another on top of the last result.
let lastWrite: Promise<unknown> = Promise.resolve();

/**
 * Sets or removes one entry, and shows it before the server answers. Account data has no
 * conditional write, so each device checks that its change is there afterwards, and makes it
 * again on top of what it finds.
 */
export const writeList = <T extends EventRef>(
  mx: MatrixClient,
  list: AccountList<T>,
  change: ListChange<T>
): Promise<void> => {
  const mine: Waiting = { list: list as unknown as AccountList<EventRef>, change };
  const target = 'set' in change ? change.set : change.remove;
  setWaiting(mx, [
    // The last word about an entry takes the place of the ones before it.
    ...waitingOf(mx).items.filter(
      ({ list: { type }, change: other }) =>
        type !== list.type || !isSame('set' in other ? other.set : other.remove, target)
    ),
    mine,
  ]);
  const forget = () =>
    setWaiting(
      mx,
      waitingOf(mx).items.filter((each) => each !== mine)
    );
  const write = lastWrite.then(async () => {
    let content = await readFromServer(mx, list.type);
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const next = changeList(list, content, change, Date.now());
      // One after another on purpose: each attempt starts from what the last one left.
      // eslint-disable-next-line no-await-in-loop
      await mx.setAccountDataRaw(list.type as any, next as any);
      // The server took it; not being able to check is no reason to call it lost.
      // eslint-disable-next-line no-await-in-loop
      content = await readFromServer(mx, list.type).catch(() => next);
      if (holdsListChange(list, content, change)) {
        mine.writtenAt = Date.now();
        // Sync may have been faster than this answer. A list without an entry that was just
        // removed says nothing: it may be from before the entry was there.
        const synced = mx.getAccountData(list.type as any)?.getContent();
        if ('set' in change && isSettled(mine, synced, mine.writtenAt)) forget();
        return;
      }
    }
    throw new Error('Another device keeps changing the list');
  });
  lastWrite = write.catch(forget);
  return write;
};
