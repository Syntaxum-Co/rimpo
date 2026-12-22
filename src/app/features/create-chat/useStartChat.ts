import { useCallback, useState } from 'react';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useAccountData } from '../../hooks/useAccountData';
import { useAlive } from '../../hooks/useAlive';
import { AccountDataEvent } from '../../../types/matrix/accountData';
import { Membership } from '../../../types/matrix/room';
import { useAgentDirectory } from '../../pages/client/phone/agents/useAgentDirectory';
import { FailureKey, failureKey } from '../../pages/client/phone/data/native';
import { directChatEncrypted, findDirectRoom } from '../../pages/client/phone/data/people';
import { createDirectChat } from './createDirectChat';

export type StartChat = {
  /** The direct chat you already have with someone, if any. */
  existingRoom: (userId: string) => string | undefined;
  /** Opens the chat you have with someone, or creates one. One at a time. */
  start: (userId: string, encryption: boolean) => void;
  /** Whose chat is being created. */
  creating?: string;
  /** The translation key of why the last attempt failed. */
  failure?: FailureKey;
  /** Agents' Matrix IDs: a chat with one is never encrypted. */
  agentIds: string[];
};

/** Finding or starting a direct chat with a person, then handing its room to `onRoom`. */
export const useStartChat = (onRoom: (roomId: string) => void): StartChat => {
  const mx = useMatrixClient();
  const alive = useAlive();
  const directEvent = useAccountData(AccountDataEvent.Direct);
  const agentIds = useAgentDirectory().matrixUserIds;
  const [creating, setCreating] = useState<string>();
  const [failure, setFailure] = useState<FailureKey>();

  const existingRoom = useCallback(
    (userId: string) =>
      findDirectRoom(
        directEvent?.getContent(),
        userId,
        (id) => mx.getRoom(id)?.getMyMembership() === Membership.Join,
        (id) => mx.getRoom(id)?.getLastActiveTimestamp() ?? 0
      ),
    [mx, directEvent]
  );

  const start = (userId: string, encryption: boolean) => {
    if (creating) return;
    const roomId = existingRoom(userId);
    if (roomId) {
      onRoom(roomId);
      return;
    }
    setCreating(userId);
    setFailure(undefined);
    createDirectChat(mx, userId, directChatEncrypted(userId, agentIds, encryption)).then(
      (newRoomId) => {
        if (alive()) onRoom(newRoomId);
      },
      (error) => {
        if (!alive()) return;
        setCreating(undefined);
        setFailure(failureKey(error));
      }
    );
  };

  return { existingRoom, start, creating, failure, agentIds };
};
