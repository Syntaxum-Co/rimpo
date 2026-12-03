import { isRoomAlias, isRoomId } from '../../utils/matrix';
import { parseMatrixToRoom, parseMatrixToRoomEvent, testMatrixTo } from '../../plugins/matrix-to';
import { tryDecodeURIComponent } from '../../utils/dom';

export type JoinAddress = { roomIdOrAlias: string; viaServers?: string[]; eventId?: string };

/** Reads a room ID, alias or matrix.to link; undefined when it is none of these. */
export const parseJoinAddress = (input: string): JoinAddress | undefined => {
  const address = input.trim();
  if (!address) return undefined;

  if (isRoomId(address) || isRoomAlias(address)) {
    return { roomIdOrAlias: address };
  }

  if (testMatrixTo(address)) {
    const decodedAddress = tryDecodeURIComponent(address);
    const toRoom = parseMatrixToRoom(decodedAddress);
    if (toRoom) {
      return { roomIdOrAlias: toRoom.roomIdOrAlias, viaServers: toRoom.viaServers };
    }

    const toEvent = parseMatrixToRoomEvent(decodedAddress);
    if (toEvent) {
      return {
        roomIdOrAlias: toEvent.roomIdOrAlias,
        viaServers: toEvent.viaServers,
        eventId: toEvent.eventId,
      };
    }
  }

  return undefined;
};
