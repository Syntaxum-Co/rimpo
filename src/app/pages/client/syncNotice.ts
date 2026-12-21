import { SyncState } from 'matrix-js-sdk';

export type SyncNotice = 'connecting' | 'reconnecting' | 'lost';

/**
 * What the desktop says about the connection. "Connecting" covers what is shown from the cache
 * and the catch-up after a lost connection, and ends with the first sync through; the others
 * last while sync requests fail.
 */
export const syncNotice = (state: SyncState | null): SyncNotice | undefined => {
  if (state === SyncState.Prepared || state === SyncState.Catchup) return 'connecting';
  if (state === SyncState.Reconnecting) return 'reconnecting';
  if (state === SyncState.Error) return 'lost';
  return undefined;
};

/** Most connects are over before this; only a slow one is worth a word. */
export const CONNECTING_DELAY_MS = 2000;

/** How long a notice waits before it shows: a lost connection is said at once. */
export const noticeDelay = (notice: SyncNotice): number =>
  notice === 'connecting' ? CONNECTING_DELAY_MS : 0;
