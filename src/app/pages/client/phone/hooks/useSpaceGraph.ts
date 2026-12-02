import { useMemo } from 'react';
import { useAtomValue } from 'jotai';
import { RoomToParents } from '../../../../../types/matrix/room';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import { roomToParentsAtom } from '../../../../state/room/roomToParents';
import { isSpace } from '../../../../utils/room';
import { SpaceGraph } from '../data/spaces';

/** Builds the space tree from the joined rooms and their `m.space.child` parents. */
export const buildSpaceGraph = (
  rooms: readonly string[],
  roomToParents: RoomToParents,
  isSpaceRoom: (roomId: string) => boolean
): SpaceGraph => {
  const children = new Map<string, string[]>();
  roomToParents.forEach((parents, child) => {
    parents.forEach((parent) => {
      const list = children.get(parent);
      if (list) list.push(child);
      else children.set(parent, [child]);
    });
  });
  return {
    topLevelSpaces: rooms.filter((id) => isSpaceRoom(id) && !roomToParents.has(id)),
    children,
    isSpace: isSpaceRoom,
  };
};

export const useSpaceGraph = (): SpaceGraph => {
  const mx = useMatrixClient();
  const rooms = useAtomValue(allRoomsAtom);
  const roomToParents = useAtomValue(roomToParentsAtom);
  return useMemo(
    () => buildSpaceGraph(rooms, roomToParents, (id) => isSpace(mx.getRoom(id))),
    [mx, rooms, roomToParents]
  );
};
