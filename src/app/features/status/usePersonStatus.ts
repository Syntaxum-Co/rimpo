import { useCallback, useSyncExternalStore } from 'react';
import { MatrixClient, User, UserEvent } from 'matrix-js-sdk';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { shownStatus } from './statusContent';

type Watch = { listeners: Map<string, Set<() => void>>; count: number; stop: () => void };
const watches = new WeakMap<MatrixClient, Watch>();

// Every message shows its sender's status, so all of them share one listener on the client.
const subscribe = (mx: MatrixClient, userId: string, listener: () => void): (() => void) => {
  let watch = watches.get(mx);
  if (!watch) {
    const listeners: Watch['listeners'] = new Map();
    const onPresence = (_: unknown, user: User) =>
      listeners.get(user.userId)?.forEach((each) => each());
    // Fires for every presence event, also when only the status changed.
    mx.on(UserEvent.LastPresenceTs, onPresence);
    watch = { listeners, count: 0, stop: () => mx.off(UserEvent.LastPresenceTs, onPresence) };
    watches.set(mx, watch);
  }
  const current = watch;
  const ofUser = current.listeners.get(userId) ?? new Set();
  current.listeners.set(userId, ofUser);
  ofUser.add(listener);
  current.count += 1;
  return () => {
    ofUser.delete(listener);
    if (ofUser.size === 0) current.listeners.delete(userId);
    current.count -= 1;
    if (current.count > 0) return;
    current.stop();
    watches.delete(mx);
  };
};

/** What a person says they are doing, live. */
export const usePersonStatus = (userId?: string): string | undefined => {
  const mx = useMatrixClient();
  return useSyncExternalStore(
    useCallback(
      (listener) => (userId ? subscribe(mx, userId, listener) : () => undefined),
      [mx, userId]
    ),
    // The SDK's own field keeps the last status after it was taken away; the event doesn't.
    () => (userId ? shownStatus(mx.getUser(userId)?.events.presence?.getContent()) : undefined)
  );
};
