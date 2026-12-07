import { useCallback } from 'react';
import { NavigateOptions, useNavigate } from 'react-router-dom';
import { useAtomValue } from 'jotai';
import { getCanonicalAliasOrRoomId } from '../utils/matrix';
import {
  getDirectRoomPath,
  getHomeRoomPath,
  getSpacePath,
  getSpaceRoomPath,
} from '../pages/pathUtils';
import { useMatrixClient } from './useMatrixClient';
import { getOrphanParents, guessPerfectParent } from '../utils/room';
import { roomToParentsAtom } from '../state/room/roomToParents';
import { mDirectAtom } from '../state/mDirectList';
import { useSelectedSpace } from './router/useSelectedSpace';
import { settingsAtom } from '../state/settings';
import { useSetting } from '../state/hooks/settings';

export const useRoomNavigate = () => {
  const navigate = useNavigate();
  const mx = useMatrixClient();
  const roomToParents = useAtomValue(roomToParentsAtom);
  const mDirects = useAtomValue(mDirectAtom);
  const spaceSelectedId = useSelectedSpace();
  const [developerTools] = useSetting(settingsAtom, 'developerTools');

  const navigateSpace = useCallback(
    (roomId: string, opts?: NavigateOptions) => {
      const roomIdOrAlias = getCanonicalAliasOrRoomId(mx, roomId);
      navigate(getSpacePath(roomIdOrAlias), opts);
    },
    [mx, navigate]
  );

  const getRoomNavigatePath = useCallback(
    (roomId: string, eventId?: string): string => {
      const roomIdOrAlias = getCanonicalAliasOrRoomId(mx, roomId);
      const openSpaceTimeline = developerTools && spaceSelectedId === roomId;

      const orphanParents = openSpaceTimeline ? [roomId] : getOrphanParents(roomToParents, roomId);
      if (orphanParents.length > 0) {
        let parentSpace: string;
        if (spaceSelectedId && orphanParents.includes(spaceSelectedId)) {
          parentSpace = spaceSelectedId;
        } else {
          parentSpace = guessPerfectParent(mx, roomId, orphanParents) ?? orphanParents[0];
        }

        const pSpaceIdOrAlias = getCanonicalAliasOrRoomId(mx, parentSpace);

        return getSpaceRoomPath(
          pSpaceIdOrAlias,
          openSpaceTimeline ? roomId : roomIdOrAlias,
          eventId
        );
      }

      if (mDirects.has(roomId)) {
        return getDirectRoomPath(roomIdOrAlias, eventId);
      }

      return getHomeRoomPath(roomIdOrAlias, eventId);
    },
    [mx, spaceSelectedId, roomToParents, mDirects, developerTools]
  );

  const navigateRoom = useCallback(
    (roomId: string, eventId?: string, opts?: NavigateOptions) => {
      navigate(getRoomNavigatePath(roomId, eventId), opts);
    },
    [navigate, getRoomNavigatePath]
  );

  /** Opens a room with a thread's side panel showing. */
  const navigateThread = useCallback(
    (roomId: string, threadRootId: string, opts?: NavigateOptions) => {
      const search = new URLSearchParams({ thread: threadRootId });
      navigate(`${getRoomNavigatePath(roomId)}?${search.toString()}`, opts);
    },
    [navigate, getRoomNavigatePath]
  );

  return {
    navigateSpace,
    navigateRoom,
    navigateThread,
    getRoomNavigatePath,
  };
};
