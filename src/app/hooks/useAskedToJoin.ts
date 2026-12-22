import { useEffect, useState } from 'react';
import { Room, RoomEvent } from 'matrix-js-sdk';
import { Membership } from '../../types/matrix/room';
import { useMatrixClient } from './useMatrixClient';

/** Whether this account's request to join the room is waiting for an answer. */
export const useAskedToJoin = (roomId?: string): boolean => {
  const mx = useMatrixClient();
  const read = () =>
    !!roomId && mx.getRoom(roomId)?.getMyMembership() === (Membership.Knock as string);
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
  return read();
};
