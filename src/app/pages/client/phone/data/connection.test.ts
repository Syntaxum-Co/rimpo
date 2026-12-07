import { describe, expect, it } from 'vitest';
import { SyncState } from 'matrix-js-sdk';
import { connectionStatus } from './connection';

describe('connectionStatus', () => {
  it.each([
    [null, undefined],
    [SyncState.Stopped, undefined],
    // Shown from the cache (or the first sync) until the first sync with the server is through.
    [SyncState.Prepared, 'connecting'],
    [SyncState.Catchup, 'connecting'],
    [SyncState.Syncing, undefined],
    [SyncState.Reconnecting, 'offline'],
    [SyncState.Error, 'offline'],
  ] as const)('%s is %s', (state, status) => {
    expect(connectionStatus(state)).toBe(status);
  });
});
