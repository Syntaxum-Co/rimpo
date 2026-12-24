import { useMemo } from 'react';
import { useAtomValue } from 'jotai';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { mDirectAtom } from '../../../state/mDirectList';
import { notesRoomIdAtom } from '../../../state/notesRoom';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { useDirects } from '../../../state/hooks/roomList';

export const useDirectRooms = () => {
  const mx = useMatrixClient();
  const mDirects = useAtomValue(mDirectAtom);
  const directs = useDirects(mx, allRoomsAtom, mDirects);
  return directs;
};

/** The same without the conversation with oneself, which has a place of its own. */
export const usePeopleRooms = () => {
  const directs = useDirectRooms();
  const notesRoomId = useAtomValue(notesRoomIdAtom);
  return useMemo(() => directs.filter((id) => id !== notesRoomId), [directs, notesRoomId]);
};
