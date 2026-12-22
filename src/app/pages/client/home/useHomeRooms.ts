import { useAtomValue } from 'jotai';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { mDirectAtom } from '../../../state/mDirectList';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { useRooms } from '../../../state/hooks/roomList';

/** Every joined room, in a space or in none, except direct messages: what Rooms lists. */
export const useHomeRooms = () => {
  const mx = useMatrixClient();
  const mDirects = useAtomValue(mDirectAtom);
  return useRooms(mx, allRoomsAtom, mDirects);
};
