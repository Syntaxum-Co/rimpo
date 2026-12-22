import { useCallback, useEffect, useState } from 'react';
import { Room, RoomEvent } from 'matrix-js-sdk';
import { useMatrixClient } from '../../../hooks/useMatrixClient';

const FAVORITE_TAG = 'm.favourite';

/** Whether the room is one of the account's favorites, and the switch for it. */
export const useFavorite = (room: Room) => {
  const mx = useMatrixClient();
  const [favorite, setFavorite] = useState(() => room.tags[FAVORITE_TAG] !== undefined);

  useEffect(() => {
    const update = () => setFavorite(room.tags[FAVORITE_TAG] !== undefined);
    update();
    room.on(RoomEvent.Tags, update);
    return () => {
      room.removeListener(RoomEvent.Tags, update);
    };
  }, [room]);

  const toggleFavorite = useCallback(
    () =>
      room.tags[FAVORITE_TAG] !== undefined
        ? mx.deleteRoomTag(room.roomId, FAVORITE_TAG)
        : mx.setRoomTag(room.roomId, FAVORITE_TAG, {}),
    [mx, room]
  );
  return { favorite, toggleFavorite };
};
