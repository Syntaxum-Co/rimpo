import { MatrixClient } from 'matrix-js-sdk';
import { storePrivateKey } from '../../client/secretStorageKeys';

/**
 * Verifies this device with the secret storage key: cross-signs it with the keys held there,
 * and loads the key backup's private key so older messages can be restored.
 */
export const verifyWithRecoveryKey = async (
  mx: MatrixClient,
  secretStorageKeyId: string,
  recoveryKey: Uint8Array
): Promise<void> => {
  const crypto = mx.getCrypto();
  if (!crypto) {
    throw new Error('Unexpected Error! Crypto object not found.');
  }

  storePrivateKey(secretStorageKeyId, recoveryKey);

  // Right after sign-in the session may not have fetched its own cross-signing public keys
  // yet, and importing the private keys from secret storage fails without them. For our own
  // user this sends a fresh /keys/query and waits for it.
  await crypto.userHasCrossSigningKeys(mx.getSafeUserId());

  await crypto.bootstrapCrossSigning({});
  await crypto.bootstrapSecretStorage({});

  await crypto.loadSessionBackupPrivateKeyFromSecretStorage();
};
