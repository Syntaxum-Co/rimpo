import { ICreateRoomStateEvent, MatrixClient, Preset, Visibility } from 'matrix-js-sdk';
import { addRoomIdToMDirect } from '../../utils/matrix';
import { createRoomEncryptionState } from '../../components/create-room';

/** Starts a private chat with `userId` and records it as a direct chat; resolves to its ID. */
export const createDirectChat = async (
  mx: MatrixClient,
  userId: string,
  encrypted: boolean
): Promise<string> => {
  const initialState: ICreateRoomStateEvent[] = [];

  if (encrypted) initialState.push(createRoomEncryptionState());

  const result = await mx.createRoom({
    is_direct: true,
    invite: [userId],
    visibility: Visibility.Private,
    preset: Preset.TrustedPrivateChat,
    initial_state: initialState,
  });

  addRoomIdToMDirect(mx, result.room_id, userId);

  return result.room_id;
};
