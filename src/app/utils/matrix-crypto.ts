import { MatrixEvent } from 'matrix-js-sdk';
import { CryptoApi } from 'matrix-js-sdk/lib/crypto-api';
import { MessageEvent } from '../../types/matrix/room';
import { isPollStartType } from '../features/polls/pollContent';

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
 * row, so the message shows once its key arrives (from the key backup, for example). A poll is
 * a message like the others, with a card in place of its text.
 */
export const getRowEventType = (mEvent: MatrixEvent): string => {
  if (mEvent.isDecryptionFailure()) return MessageEvent.RoomMessageEncrypted;
  return isPollStartType(mEvent.getType()) ? MessageEvent.RoomMessage : mEvent.getType();
};
