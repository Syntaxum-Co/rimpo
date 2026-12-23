import { Room } from 'matrix-js-sdk';
import { useCallback, useEffect, useMemo } from 'react';
import { useStateEventCallback } from './useStateEventCallback';
import { useForceUpdate } from './useForceUpdate';
import { getStateEvent } from '../utils/room';
import { StateEvent } from '../../types/matrix/room';

export const useStateEvent = (room: Room, eventType: StateEvent, stateKey = '') => {
  const [updateCount, forceUpdate] = useForceUpdate();

  useStateEventCallback(
    room.client,
    useCallback(
      (event) => {
        if (
          event.getRoomId() === room.roomId &&
          event.getType() === eventType &&
          event.getStateKey() === stateKey
        ) {
          forceUpdate();
        }
      },
      [room, eventType, stateKey, forceUpdate]
    )
  );

  const current = useMemo(
    () => getStateEvent(room, eventType, stateKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [room, eventType, stateKey, updateCount]
  );

  // It may have changed after it was read and before the listener above was there, as when the
  // first sync lands while the app starts from its saved state.
  useEffect(() => {
    if (getStateEvent(room, eventType, stateKey) !== current) forceUpdate();
  }, [room, eventType, stateKey, current, forceUpdate]);

  return current;
};
