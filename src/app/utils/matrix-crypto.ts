import { MatrixEvent } from 'matrix-js-sdk';
import { CryptoApi } from 'matrix-js-sdk/lib/crypto-api';
import { MessageEvent } from '../../types/matrix/room';

export const verifiedDevice = async (
  api: CryptoApi,
  userId: string,
  deviceId: string
): Promise<boolean | null> => {
  const status = await api.getDeviceVerificationStatus(userId, deviceId);

  if (!status) return null;

  const verified = status.crossSigningVerified;
  return verified;
};

/**
 * The type to pick an event's row by. The SDK gives an event it failed to decrypt the type
 * `m.room.message`, whose row does not wait for a decryption. A failed event keeps the encrypted
 * row, so the message shows once its key arrives (from the key backup, for example).
 */
export const getRowEventType = (mEvent: MatrixEvent): string =>
  mEvent.isDecryptionFailure() ? MessageEvent.RoomMessageEncrypted : mEvent.getType();
