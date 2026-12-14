import { useAtomValue } from 'jotai';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import { Membership } from '../../../../../types/matrix/room';
import { roomListReady } from '../data/conversations';

/**
 * Whether the room list holds the client's joined rooms yet. Until it does, lists show
 * skeleton rows and the bottom bar shows no counts.
 */
export const useRoomListReady = (): boolean => {
  const mx = useMatrixClient();
  const listed = useAtomValue(allRoomsAtom).length;
  // Only counted while the list is empty, which lasts until the atoms are bound.
  const joined =
    listed > 0
      ? listed
      : mx.getRooms().filter((room) => room.getMyMembership() === Membership.Join).length;
  return roomListReady(listed, joined);
};
