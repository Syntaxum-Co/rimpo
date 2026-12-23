import { IContent, MatrixClient, MatrixError, Method, Room } from 'matrix-js-sdk';
import type { useStore } from 'jotai';
import { StateEvent } from '../../../../types/matrix/room';
import {
  DELAYED_EVENTS,
  isSameMessage,
  parseScheduled,
  readSupport,
  reconcileStopped,
  ScheduledMessage,
  SchedulingSupport,
  StoppedMessage,
} from './scheduledList';
import {
  replacingAtom,
  scheduledMessagesAtom,
  schedulingSupportAtom,
  stoppedMessagesAtom,
} from './scheduledState';

/*
 * Scheduled messages are the server's delayed events (MSC4140): it holds the text and sends it
 * at its time, whether rimpo is open or not. There is no timer here to fall back to.
 *
 * Nothing is scheduled in an encrypted room. matrix-js-sdk sends delayed events unencrypted, and
 * its public API has no way to encrypt an event without sending it.
 *
 * The requests are made here and not by the SDK's `_unstable_*DelayedEvent*` calls, for two
 * reasons. Those trust a `/versions` answer that is kept until the app restarts, so they go on
 * refusing after the server turned the feature on. And they ask for the delay in a query
 * parameter of the ordinary send request, which servers are dropping: one that ignores it would
 * send the message at once.
 */

export type JotaiStore = ReturnType<typeof useStore>;

const UNSTABLE = { prefix: `/_matrix/client/unstable/${DELAYED_EVENTS}` };
/** How long a "yes" of the server holds before a menu asks again. */
const SUPPORT_FRESH_MS = 30_000;
const LIST_FRESH_MS = 5_000;
/** Two times this close are the same choice, made again after a failure. */
const SAME_TIME_MS = 2 * 60_000;
const MAX_WAIT_MS = 10_000;

export type ScheduleFailure =
  /** The room is encrypted. */
  | 'encrypted'
  /** The server has it turned off. */
  | 'off'
  /** The time is over. */
  | 'past'
  /** Later than the server allows. */
  | 'too_late'
  /** Rate limit, or too many scheduled messages. */
  | 'busy'
  /** Already sent, or cancelled on another device. */
  | 'gone'
  | 'failed';

export class ScheduleError extends Error {
  constructor(readonly failure: ScheduleFailure) {
    super(`Could not schedule: ${failure}`);
  }
}

/** The server answered and refused, so the request had no effect. */
const isRefusal = (error: unknown): error is MatrixError =>
  error instanceof MatrixError && !!error.httpStatus && error.httpStatus < 500;

const isUnrecognized = (error: unknown) =>
  error instanceof MatrixError && error.errcode === 'M_UNRECOGNIZED';

export const toScheduleError = (error: unknown): ScheduleError => {
  if (error instanceof ScheduleError) return error;
  if (error instanceof MatrixError) {
    if (error.errcode === 'M_LIMIT_EXCEEDED') return new ScheduleError('busy');
    if (error.errcode && /(DELAY_TOO_LARGE|MAX_DELAY_EXCEEDED)$/.test(error.errcode)) {
      return new ScheduleError('too_late');
    }
  }
  return new ScheduleError('failed');
};

let supportCheck: { mx: MatrixClient; at: number; result: Promise<SchedulingSupport> } | undefined;

/**
 * Asks the server whether it schedules messages. A "yes" is kept for a short time; anything else
 * is asked again, so that turning it on works without signing in again.
 */
export const checkSchedulingSupport = (
  mx: MatrixClient,
  store: JotaiStore,
  force = false
): Promise<SchedulingSupport> => {
  if (!force && supportCheck?.mx === mx && Date.now() - supportCheck.at < SUPPORT_FRESH_MS) {
    return supportCheck.result;
  }
  const ask = async (): Promise<SchedulingSupport> => {
    try {
      const versions = await mx.http.authedRequest(
        Method.Get,
        '/_matrix/client/versions',
        undefined,
        undefined,
        { prefix: '' }
      );
      if (readSupport(versions).state !== 'on') return readSupport(versions);
      // Only for the limit: a server without this still schedules, and refuses what is too far.
      return readSupport(versions, await mx.fetchCapabilities().catch(() => undefined));
    } catch {
      return { state: 'unknown' };
    }
  };
  const check = { mx, at: Date.now(), result: ask() };
  supportCheck = check;
  check.result.then((support) => {
    if (supportCheck !== check) return;
    store.set(schedulingSupportAtom, support);
    if (support.state !== 'on') supportCheck = undefined;
  });
  return check.result;
};

const isEncrypted = async (mx: MatrixClient, room: Room): Promise<boolean> =>
  room.hasEncryptionStateEvent() ||
  !!(await mx.getCrypto()?.isEncryptionEnabledInRoom(room.roomId));

/** Asks the server too: this device may not have heard yet that the room became encrypted. */
const assertNotEncrypted = async (mx: MatrixClient, room: Room): Promise<void> => {
  if (await isEncrypted(mx, room)) throw new ScheduleError('encrypted');
  try {
    await mx.getStateEvent(room.roomId, StateEvent.RoomEncryption, '');
  } catch (error) {
    if (error instanceof MatrixError && error.errcode === 'M_NOT_FOUND') return;
    throw toScheduleError(error);
  }
  throw new ScheduleError('encrypted');
};

/** False when the server no longer has it: it was sent, or cancelled elsewhere. */
const cancelDelayed = async (mx: MatrixClient, delayId: string): Promise<boolean> => {
  const path = `/delayed_events/${encodeURIComponent(delayId)}`;
  try {
    try {
      await mx.http.authedRequest(Method.Post, `${path}/cancel`, undefined, {}, UNSTABLE);
    } catch (error) {
      if (!isUnrecognized(error)) throw error;
      // Earlier revisions of MSC4140 named the action in the body.
      await mx.http.authedRequest(Method.Post, path, undefined, { action: 'cancel' }, UNSTABLE);
    }
    return true;
  } catch (error) {
    if (error instanceof MatrixError && error.errcode === 'M_NOT_FOUND') return false;
    throw error;
  }
};

const setStopped = (store: JotaiStore, update: (items: StoppedMessage[]) => StoppedMessage[]) =>
  store.set(stoppedMessagesAtom, update);

const forget = (store: JotaiStore, id: string) =>
  setStopped(store, (items) => items.filter((item) => item.id !== id));

/**
 * A room can become encrypted while a message waits, and the server would still send it in the
 * clear. It is cancelled and its text kept. This works only while rimpo is open somewhere.
 */
const stopInEncryptedRooms = async (
  mx: MatrixClient,
  store: JotaiStore,
  items: ScheduledMessage[]
): Promise<ScheduledMessage[]> => {
  const left: ScheduledMessage[] = [];
  // One after another: the server limits how fast these requests may come.
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const room = mx.getRoom(item.roomId);
    // eslint-disable-next-line no-await-in-loop
    if (!room || !(await isEncrypted(mx, room))) {
      left.push(item);
    } else {
      // eslint-disable-next-line no-await-in-loop
      const cancelled = await cancelDelayed(mx, item.delayId).catch(() => undefined);
      if (cancelled) {
        setStopped(store, (stopped) => [
          ...stopped.filter(({ id }) => id !== item.delayId),
          {
            id: item.delayId,
            roomId: item.roomId,
            content: item.content,
            reason: 'encrypted',
            replaces: item.delayId,
            settled: 'cancelled',
          },
        ]);
      }
      // Not known: it stays in the list, and the next refresh tries again.
      if (cancelled === undefined) left.push(item);
    }
  }
  return left;
};

const fetchScheduled = async (mx: MatrixClient): Promise<ScheduledMessage[]> => {
  const load = async () =>
    parseScheduled(
      await mx.http.authedRequest(Method.Get, '/delayed_events', undefined, undefined, UNSTABLE)
    );
  try {
    return await load();
  } catch (error) {
    if (!(error instanceof MatrixError) || error.errcode !== 'M_LIMIT_EXCEEDED') throw error;
    const ms = Math.min(error.getRetryAfterMs() ?? 1000, MAX_WAIT_MS);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    });
    return load();
  }
};

let refreshing: Promise<unknown> = Promise.resolve();
let refreshedAt = 0;

/** Reads the server's list. One at a time, so an older answer never replaces a newer one. */
export const refreshScheduled = (
  mx: MatrixClient,
  store: JotaiStore
): Promise<ScheduledMessage[]> => {
  const run = async () => {
    const items = await stopInEncryptedRooms(mx, store, await fetchScheduled(mx));
    refreshedAt = Date.now();
    store.set(scheduledMessagesAtom, items);
    setStopped(store, (stopped) => reconcileStopped(stopped, items, store.get(replacingAtom)));
    return items;
  };
  const refresh = refreshing.then(run, run);
  refreshing = refresh;
  return refresh;
};

/** Reads the list again unless that just happened: the server doesn't tell of other devices. */
export const refreshOldScheduled = (mx: MatrixClient, store: JotaiStore) => {
  const { state } = store.get(schedulingSupportAtom);
  if (state !== 'on' && state !== 'too_short') return;
  if (Date.now() - refreshedAt < LIST_FRESH_MS) return;
  refreshScheduled(mx, store).catch(() => undefined);
};

const putDelayed = async (
  mx: MatrixClient,
  roomId: string,
  content: IContent,
  delay: number
): Promise<string | undefined> => {
  const room = `/rooms/${encodeURIComponent(roomId)}`;
  const txnId = encodeURIComponent(mx.makeTxnId());
  type Answer = { delay_id?: string };
  try {
    const answer = await mx.http.authedRequest<Answer>(
      Method.Put,
      `${room}/delayed_event/m.room.message/${txnId}`,
      undefined,
      { delay_ms: delay, content },
      UNSTABLE
    );
    return answer.delay_id;
  } catch (error) {
    if (!isUnrecognized(error)) throw error;
  }
  // A server from before that endpoint, which does know the parameter.
  const answer = await mx.http.authedRequest<Answer>(
    Method.Put,
    `${room}/send/m.room.message/${txnId}`,
    { [`${DELAYED_EVENTS}.delay`]: delay },
    content
  );
  return answer.delay_id;
};

const checkTime = (store: JotaiStore, sendAt: number): number => {
  const support = store.get(schedulingSupportAtom);
  const delay = sendAt - Date.now();
  if (delay <= 0) throw new ScheduleError('past');
  if (support.state === 'on' && support.maxDelay && delay > support.maxDelay) {
    throw new ScheduleError('too_late');
  }
  return delay;
};

/** Requests whose answer never came: the server may hold the message. */
let uncertain: Array<{ roomId: string; content: IContent; sendAt: number }> = [];

/**
 * Hands the message to the server. Throws a `ScheduleError` when it isn't scheduled, or when that
 * isn't known; trying the same again then doesn't schedule it twice.
 */
export const scheduleMessage = async (
  mx: MatrixClient,
  store: JotaiStore,
  room: Room,
  content: IContent,
  sendAt: number
): Promise<void> => {
  const { roomId } = room;
  const message = { roomId, content };
  const find = async () =>
    (await refreshScheduled(mx, store)).find((item) => isSameMessage(item, message));
  const settle = () => {
    uncertain = uncertain.filter((other) => !isSameMessage(other, message));
  };

  checkTime(store, sendAt);
  await assertNotEncrypted(mx, room);
  const earlier = uncertain.find((other) => isSameMessage(other, message));
  if (earlier) {
    try {
      const found = await find();
      if (found && Math.abs(found.sendAt - sendAt) < SAME_TIME_MS) {
        settle();
        return;
      }
      const sent = found ? !(await cancelDelayed(mx, found.delayId)) : earlier.sendAt <= Date.now();
      settle();
      if (sent) throw new ScheduleError('gone');
    } catch (error) {
      throw toScheduleError(error);
    }
  }

  try {
    const delay = checkTime(store, sendAt);
    const delayId = await putDelayed(mx, roomId, content, delay);
    // Without an ID the server sent it at once; it shows up in the room like any other.
    if (delayId) {
      const item = { delayId, roomId, sendAt: Date.now() + delay, content };
      store.set(scheduledMessagesAtom, (items) =>
        [...items, item].sort((a, b) => a.sendAt - b.sendAt)
      );
    }
    refreshScheduled(mx, store).catch(() => undefined);
  } catch (error) {
    if (error instanceof MatrixError && error.httpStatus === 403) {
      // Turned off since the last check, or no permission to write in the room.
      const { state } = await checkSchedulingSupport(mx, store, true);
      throw new ScheduleError(state === 'off' ? 'off' : 'failed');
    }
    if (error instanceof ScheduleError || isRefusal(error)) throw toScheduleError(error);
    uncertain.push({ ...message, sendAt });
    const found = await find().catch(() => undefined);
    if (!found) throw new ScheduleError('failed');
    settle();
  }
};

/** Cancels a scheduled message. Throws `gone` when it was too late. */
export const cancelScheduled = async (
  mx: MatrixClient,
  store: JotaiStore,
  message: ScheduledMessage
): Promise<void> => {
  try {
    if (!(await cancelDelayed(mx, message.delayId))) throw new ScheduleError('gone');
    store.set(scheduledMessagesAtom, (items) =>
      items.filter((item) => item.delayId !== message.delayId)
    );
  } catch (error) {
    refreshScheduled(mx, store).catch(() => undefined);
    throw toScheduleError(error);
  }
};

/**
 * Changes a scheduled message. The server can't, so the old one is cancelled first and only then
 * is the new one scheduled: two are never waiting at once. In between, and when the second step
 * fails, the new text is kept with the stopped messages. Calling it again goes on from there.
 */
export const changeScheduled = async (
  mx: MatrixClient,
  store: JotaiStore,
  room: Room,
  message: ScheduledMessage,
  content: IContent,
  sendAt: number
): Promise<void> => {
  const { roomId, delayId } = message;
  // What would make the second step fail for sure is found out before the first.
  checkTime(store, sendAt);
  await assertNotEncrypted(mx, room);

  const setReplacing = (busy: boolean) => {
    const next = new Set(store.get(replacingAtom));
    if (busy) next.add(delayId);
    else next.delete(delayId);
    store.set(replacingAtom, next);
  };
  const keep = (settled: StoppedMessage['settled']) =>
    setStopped(store, (items) => [
      ...items.filter(({ id }) => id !== delayId),
      { id: delayId, roomId, content, reason: 'change', replaces: delayId, settled },
    ]);
  const earlier = store.get(stoppedMessagesAtom).find(({ id }) => id === delayId);
  setReplacing(true);
  try {
    keep(earlier?.settled);
    if (earlier?.settled !== 'cancelled') {
      let cancelled: boolean;
      try {
        cancelled = await cancelDelayed(mx, delayId);
      } catch (error) {
        // Refused: it waits as before. With no answer, the server's list tells later.
        if (isRefusal(error)) forget(store, delayId);
        throw toScheduleError(error);
      }
      // Gone before its time after an earlier try: that try did cancel it.
      if (!cancelled && !(earlier && message.sendAt > Date.now())) {
        forget(store, delayId);
        throw new ScheduleError('gone');
      }
      store.set(scheduledMessagesAtom, (items) => items.filter((item) => item.delayId !== delayId));
      keep('cancelled');
    }
    await scheduleMessage(mx, store, room, content, sendAt);
    forget(store, delayId);
  } finally {
    setReplacing(false);
    refreshScheduled(mx, store).catch(() => undefined);
  }
};

/** Takes a stopped text out of the list, to put it back in the message field. */
export const forgetStopped = forget;
