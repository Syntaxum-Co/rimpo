import { useMemo } from 'react';
import { useAtomValue } from 'jotai';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useSidebarItems } from '../../../hooks/useSidebarItems';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { roomToParentsAtom } from '../../../state/room/roomToParents';
import { useOrphanSpaces } from '../../../state/hooks/roomList';
import { factoryRoomIdByActivity, factoryRoomIdByAtoZ } from '../../../utils/sort';
import { roomToUnreadAtom } from '../../../state/room/roomToUnread';
import { childrenBySpace, NavSection, spaceTree } from '../../../features/room-nav';
import { Membership } from '../../../../types/matrix/room';
import { useDirectRooms } from '../direct/useDirectRooms';
import { useRoomListRevision } from '../phone/hooks/usePreview';
import { useSpaceEntries } from '../phone/hooks/useSpaceGraph';

/** The section of rooms that are in no space. */
export const OTHER_ROOMS_SECTION = 'room';

/** The direct messages at the end of the list; all of them are under Direct. */
export const DIRECT_SECTION = 'direct';
const DIRECT_ROWS = 5;

/**
 * The Rooms list: the rooms of each space in the icon rail's order, with nested spaces under
 * their parent; the rooms in no space; then the latest direct messages and any unread one. A
 * space without rooms is left out: it is on the rail.
 */
export const useHomeSections = (): NavSection[] => {
  const mx = useMatrixClient();
  const { entries, roomsFor } = useSpaceEntries();
  const roomToParents = useAtomValue(roomToParentsAtom);
  const orphanSpaces = useOrphanSpaces(mx, allRoomsAtom, roomToParents);
  const [sidebarItems] = useSidebarItems(orphanSpaces);
  const directs = useDirectRooms();
  const roomToUnread = useAtomValue(roomToUnreadAtom);
  const revision = useRoomListRevision();

  const rooms = useMemo(() => {
    const order = sidebarItems.flatMap((item) => (typeof item === 'string' ? item : item.content));
    const position = (spaceId: string) => {
      const index = order.indexOf(spaceId);
      return index < 0 ? order.length : index;
    };
    const byName = (ids: readonly string[]) => [...ids].sort(factoryRoomIdByAtoZ(mx));
    const children = childrenBySpace(roomToParents);
    const subspacesOf = (id: string) =>
      byName(
        (children.get(id) ?? []).filter((child) => {
          const room = mx.getRoom(child);
          return room?.isSpaceRoom() && room.getMyMembership() === Membership.Join;
        })
      );

    const spaces = entries
      .flatMap((entry) => (entry.kind === 'space' ? [entry] : []))
      .sort((a, b) => position(a.spaceId) - position(b.spaceId))
      .flatMap((entry): NavSection[] => {
        const listed = new Set(roomsFor(entry));
        if (listed.size === 0) return [];
        return spaceTree(entry.spaceId, subspacesOf).map(({ id, depth }) => ({
          id,
          depth,
          roomIds: byName((children.get(id) ?? []).filter((child) => listed.has(child))),
        }));
      });
    return [...spaces, { id: OTHER_ROOMS_SECTION, roomIds: byName(roomsFor({ kind: 'other' })) }];
  }, [mx, entries, roomsFor, sidebarItems, roomToParents]);

  return useMemo(() => {
    const latest = [...directs]
      .sort(factoryRoomIdByActivity(mx))
      .filter((id, index) => index < DIRECT_ROWS || roomToUnread.has(id));
    return [...rooms, { id: DIRECT_SECTION, roomIds: latest }];
    // The revision changes when activity does, which `mx` does not show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mx, rooms, directs, roomToUnread, revision]);
};
