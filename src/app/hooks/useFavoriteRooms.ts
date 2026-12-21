import { useCallback, useEffect } from 'react';
import { RoomEvent } from 'matrix-js-sdk';
import { useMatrixClient } from './useMatrixClient';
import { useForceUpdate } from './useForceUpdate';

/** The Matrix tag behind "Favorites", shared with other clients and the user's devices. */
export const FAVORITE_TAG = 'm.favourite';

/** Tells whether a room is a favorite; the function changes whenever a room's tags do. */
export const useIsFavoriteRoom = (): ((roomId: string) => boolean) => {
  const mx = useMatrixClient();
  const [revision, refresh] = useForceUpdate();

  useEffect(() => {
    mx.on(RoomEvent.Tags, refresh);
    return () => {
      mx.off(RoomEvent.Tags, refresh);
    };
  }, [mx, refresh]);

  return useCallback(
    (roomId: string) => mx.getRoom(roomId)?.tags[FAVORITE_TAG] !== undefined,
    // `revision` stands for the tags, which the client changes in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mx, revision]
  );
};
