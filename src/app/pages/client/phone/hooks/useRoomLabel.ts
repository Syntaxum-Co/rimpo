import { useCallback } from 'react';
import { useAtomValue } from 'jotai';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { mDirectAtom } from '../../../../state/mDirectList';

/** "#name" for rooms, the person's name for direct messages. */
export const useRoomLabel = (): ((roomId: string) => string) => {
  const mx = useMatrixClient();
  const directs = useAtomValue(mDirectAtom);
  return useCallback(
    (roomId: string) => {
      const name = mx.getRoom(roomId)?.name ?? roomId;
      return directs.has(roomId) ? name : `#${name}`;
    },
    [mx, directs]
  );
};
