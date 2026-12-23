import { useEffect } from 'react';
import { MatrixEvent, RoomStateEvent } from 'matrix-js-sdk';
import { useAtomValue, useStore } from 'jotai';
import { StateEvent } from '../../../../types/matrix/room';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { scheduledMessagesAtom, schedulingSupportAtom } from './scheduledState';
import { checkSchedulingSupport, refreshOldScheduled, refreshScheduled } from './scheduler';

/** After a message's time, how long until the list is read again without it. */
const SENT_AFTER_MS = 2_000;
const SOONEST_REFRESH_MS = 5_000;
/** Timers can't wait for longer than 24 days, and sleep stops them anyway. */
const LATEST_REFRESH_MS = 60 * 60_000;

/**
 * Keeps the list of scheduled messages as the server has it: other devices change it too, and
 * the server sends from it. Nothing here sends a message.
 */
export function ScheduledMessagesFeature() {
  const mx = useMatrixClient();
  const store = useStore();
  const { state } = useAtomValue(schedulingSupportAtom);
  const items = useAtomValue(scheduledMessagesAtom);
  const supported = state === 'on' || state === 'too_short';

  useEffect(() => {
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      const known = store.get(schedulingSupportAtom).state;
      if (known === 'on' || known === 'too_short') {
        refreshOldScheduled(mx, store);
      } else {
        checkSchedulingSupport(mx, store);
      }
    };
    look();
    window.addEventListener('online', look);
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
    return () => {
      window.removeEventListener('online', look);
      window.removeEventListener('focus', look);
      document.removeEventListener('visibilitychange', look);
    };
  }, [mx, store]);

  useEffect(() => {
    if (supported) refreshScheduled(mx, store).catch(() => undefined);
  }, [mx, store, supported]);

  // A message that waits in a room which becomes encrypted must not be sent; see the scheduler.
  useEffect(() => {
    const onState = (event: MatrixEvent) => {
      if (event.getType() !== StateEvent.RoomEncryption) return;
      const roomId = event.getRoomId();
      if (!store.get(scheduledMessagesAtom).some((item) => item.roomId === roomId)) return;
      // Also starts the timer below again, which repeats this soon if it fails.
      store.set(scheduledMessagesAtom, (all) => [...all]);
      refreshScheduled(mx, store).catch(() => undefined);
    };
    mx.on(RoomStateEvent.Events, onState);
    return () => {
      mx.removeListener(RoomStateEvent.Events, onState);
    };
  }, [mx, store]);

  useEffect(() => {
    if (items.length === 0) return undefined;
    const unsafe = items.some(({ roomId }) => mx.getRoom(roomId)?.hasEncryptionStateEvent());
    const wait = unsafe ? 0 : items[0].sendAt + SENT_AFTER_MS - Date.now();
    // Repeats only when reading the list failed: a new list starts this again.
    const timer = setInterval(
      () => refreshScheduled(mx, store).catch(() => undefined),
      Math.min(Math.max(wait, SOONEST_REFRESH_MS), LATEST_REFRESH_MS)
    );
    return () => clearInterval(timer);
  }, [mx, store, items]);

  return null;
}
