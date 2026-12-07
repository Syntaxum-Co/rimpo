import { MatrixClient, Room } from 'matrix-js-sdk';
import { RoomPinnedEventsEventContent } from 'matrix-js-sdk/lib/types';
import { StateEvent } from '../../../../types/matrix/room';
import { getStateEvent } from '../../../utils/room';

/** Removes one event from the room's pinned list (Cinny's unpin). */
export const unpinEvent = (mx: MatrixClient, room: Room, eventId: string) => {
  const pinEvent = getStateEvent(room, StateEvent.RoomPinnedEvents);
  const content = pinEvent?.getContent<RoomPinnedEventsEventContent>() ?? { pinned: [] };
  const newContent: RoomPinnedEventsEventContent = {
    pinned: content.pinned.filter((id) => id !== eventId),
  };

  return mx.sendStateEvent(room.roomId, StateEvent.RoomPinnedEvents as any, newContent);
};
