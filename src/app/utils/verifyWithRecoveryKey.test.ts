import { describe, expect, it, vi } from 'vitest';
import type { MatrixClient } from 'matrix-js-sdk';
import { verifyWithRecoveryKey } from './verifyWithRecoveryKey';

vi.mock('../../client/secretStorageKeys', () => ({ storePrivateKey: vi.fn() }));

/** A crypto API that logs each call, and resolves the keys query only when told to. */
const fakeClient = () => {
  const calls: string[] = [];
  let finishKeysQuery: () => void = () => undefined;
  const crypto = {
    userHasCrossSigningKeys: vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          calls.push('keys query sent');
          finishKeysQuery = () => {
            calls.push('keys query done');
            resolve(true);
          };
        })
    ),
    bootstrapCrossSigning: vi.fn(async () => {
      calls.push('bootstrapCrossSigning');
    }),
    bootstrapSecretStorage: vi.fn(async () => {
      calls.push('bootstrapSecretStorage');
    }),
    loadSessionBackupPrivateKeyFromSecretStorage: vi.fn(async () => {
      calls.push('loadSessionBackupPrivateKeyFromSecretStorage');
    }),
  };
  const mx = {
    getCrypto: () => crypto,
    getSafeUserId: () => '@bob:localhost',
  } as unknown as MatrixClient;
  return { mx, crypto, calls, finishKeysQuery: () => finishKeysQuery() };
};

describe('verifyWithRecoveryKey', () => {
  it('fetches our own cross-signing keys before importing the private ones', async () => {
    const { mx, crypto, calls, finishKeysQuery } = fakeClient();
    const done = verifyWithRecoveryKey(mx, 'key-id', new Uint8Array(32));
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    // A new session has not fetched its keys yet: nothing is imported until it has.
    expect(crypto.bootstrapCrossSigning).not.toHaveBeenCalled();
    finishKeysQuery();
    await done;
    expect(crypto.userHasCrossSigningKeys).toHaveBeenCalledWith('@bob:localhost');
    expect(calls).toEqual([
      'keys query sent',
      'keys query done',
      'bootstrapCrossSigning',
      'bootstrapSecretStorage',
      'loadSessionBackupPrivateKeyFromSecretStorage',
    ]);
  });
});
