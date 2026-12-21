import { useMemo } from 'react';
import { useAtomValue } from 'jotai';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useSidebarItems } from '../../../hooks/useSidebarItems';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { roomToParentsAtom } from '../../../state/room/roomToParents';
import { useOrphanSpaces } from '../../../state/hooks/roomList';
import { factoryRoomIdByAtoZ } from '../../../utils/sort';
import type { NavSection } from '../../../features/room-nav';
import { useSpaceEntries } from '../phone/hooks/useSpaceGraph';

/** The section of rooms that are in no space. */
export const OTHER_ROOMS_SECTION = 'room';

/**
 * The rooms of the Rooms list by space, in the icon rail's order, with those of subspaces
 * flattened in as on the phone; the rooms in no space come last. Spaces without rooms are left
 * out: they are on the rail.
 */
export const useHomeSections = (): NavSection[] => {
  const mx = useMatrixClient();
  const { entries, roomsFor } = useSpaceEntries();
  const roomToParents = useAtomValue(roomToParentsAtom);
  const orphanSpaces = useOrphanSpaces(mx, allRoomsAtom, roomToParents);
  const [sidebarItems] = useSidebarItems(orphanSpaces);

  return useMemo(() => {
    const order = sidebarItems.flatMap((item) => (typeof item === 'string' ? item : item.content));
    const position = (spaceId: string) => {
      const index = order.indexOf(spaceId);
      return index < 0 ? order.length : index;
    };
    const spaces = entries
      .flatMap((entry) => (entry.kind === 'space' ? [entry] : []))
      .sort((a, b) => position(a.spaceId) - position(b.spaceId))
      .map((entry) => ({ id: entry.spaceId, roomIds: roomsFor(entry) }));
    return [...spaces, { id: OTHER_ROOMS_SECTION, roomIds: roomsFor({ kind: 'other' }) }]
      .filter(({ roomIds }) => roomIds.length > 0)
      .map(({ id, roomIds }) => ({ id, roomIds: [...roomIds].sort(factoryRoomIdByAtoZ(mx)) }));
  }, [mx, entries, roomsFor, sidebarItems]);
};
