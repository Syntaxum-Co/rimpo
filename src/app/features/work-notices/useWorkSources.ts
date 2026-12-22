import { useMemo } from 'react';
import type { Room } from 'matrix-js-sdk';
import { StateEvent } from '../../../types/matrix/room';
import { useStateEvent } from '../../hooks/useStateEvent';
import { readWorkSources, WORK_SOURCES_EVENT } from './workSources';

/** The accounts the room trusts for work notices, kept current as its state changes. */
export const useWorkSources = (room: Room): string[] => {
  const event = useStateEvent(room, WORK_SOURCES_EVENT as StateEvent);
  const powerLevels = useStateEvent(room, StateEvent.RoomPowerLevels);
  return useMemo(() => readWorkSources(event, powerLevels), [event, powerLevels]);
};
