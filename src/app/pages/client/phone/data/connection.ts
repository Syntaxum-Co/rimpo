import { SyncState } from 'matrix-js-sdk';

/** What the tab-root header says about the connection instead of the workspace name. */
export type ConnectionStatus = 'connecting' | 'offline';

/**
 * The connection as the header shows it. "Connecting" covers the list shown from the cache
 * (or a first sync still being processed) and the catch-up after a lost connection, and ends
 * with the first sync through; "offline" lasts while sync requests fail.
 */
export const connectionStatus = (state: SyncState | null): ConnectionStatus | undefined => {
  if (state === SyncState.Prepared || state === SyncState.Catchup) return 'connecting';
  if (state === SyncState.Reconnecting || state === SyncState.Error) return 'offline';
  return undefined;
};
