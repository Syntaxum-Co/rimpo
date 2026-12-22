import { useEffect, useState } from 'react';
import { Room, RoomEvent } from 'matrix-js-sdk';
import { Membership } from '../../types/matrix/room';
import { useMatrixClient } from './useMatrixClient';

/**
 * How this account gets into a room it is not in: `join`, `ask` where someone has to let people
 * in, or `asked` while a request waits. An invite, or a request someone accepted, means `join`.
 */
export const useJoinMode = (roomId?: string, joinRule?: string): 'join' | 'ask' | 'asked' => {
  const mx = useMatrixClient();
  const [, refresh] = useState(0);
  useEffect(() => {
    const handle = (room: Room) => {
      if (room.roomId === roomId) refresh((n) => n + 1);
    };
    mx.on(RoomEvent.MyMembership, handle);
    return () => {
      mx.off(RoomEvent.MyMembership, handle);
    };
  }, [mx, roomId]);

  const membership = roomId ? mx.getRoom(roomId)?.getMyMembership() : undefined;
  if (membership === Membership.Knock) return 'asked';
  return joinRule === 'knock' && membership !== Membership.Invite ? 'ask' : 'join';
};
