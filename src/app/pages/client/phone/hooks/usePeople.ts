import { useEffect, useMemo, useState } from 'react';
import { useAtomValue } from 'jotai';
import { MatrixClient, RoomMember } from 'matrix-js-sdk';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { mDirectAtom } from '../../../../state/mDirectList';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import { getMxIdLocalPart } from '../../../../utils/matrix';
import { isSpace } from '../../../../utils/room';
import { factoryRoomIdByActivity } from '../../../../utils/sort';
import { directRoomIds } from '../data/direct';
import { Person, recentPartners, sharedRoomPeople } from '../data/people';

const DIRECTORY_DELAY_MS = 300;
const DIRECTORY_LIMIT = 20;
const SHARED_ROOMS = 50;
const MEMBERS_PER_ROOM = 100;
// Names are resolved for this many; typing searches the directory for the rest.
const SHARED_PEOPLE = 200;

/** A person as the client knows them: their name and picture in a room you share. */
const knownPerson = (mx: MatrixClient, userId: string, roomIds: readonly string[]): Person => {
  let member: RoomMember | null | undefined;
  // Stops at the first room that has them.
  roomIds.some((id) => {
    member = mx.getRoom(id)?.getMember(userId);
    return !!member;
  });
  const user = mx.getUser(userId);
  return {
    userId,
    name: member?.name || user?.displayName || getMxIdLocalPart(userId) || userId,
    avatarMxc: member?.getMxcAvatarUrl() || user?.avatarUrl || undefined,
  };
};

/**
 * The people the new-message screen offers before the directory answers: recent
 * direct-message partners (newest first) and people from rooms you share (most shared first),
 * from the 50 most recently active rooms and up to 100 members each. Read once per room list
 * change.
 */
export const useKnownPeople = (): { recent: Person[]; shared: Person[] } => {
  const mx = useMatrixClient();
  const rooms = useAtomValue(allRoomsAtom);
  const directs = useAtomValue(mDirectAtom);
  return useMemo(() => {
    const ownUserId = mx.getSafeUserId();
    const directIds = directRoomIds(
      rooms,
      directs,
      (id) => mx.getRoom(id)?.getLastActiveTimestamp() ?? 0
    );
    const recentIds = recentPartners(directIds, (id) => mx.getRoom(id)?.guessDMUserId(), ownUserId);
    // The most recently active shared rooms, and the first members of each, bound the work on
    // large accounts; the directory finds everyone else.
    const groupIds = rooms
      .filter((id) => !directs.has(id) && !isSpace(mx.getRoom(id)))
      .sort(factoryRoomIdByActivity(mx))
      .slice(0, SHARED_ROOMS);
    const sharedIds = sharedRoomPeople(
      groupIds.map(
        (id) =>
          mx
            .getRoom(id)
            ?.getJoinedMembers()
            .slice(0, MEMBERS_PER_ROOM)
            .map((m) => m.userId) ?? []
      ),
      ownUserId
    );
    return {
      recent: recentIds.map((userId) => knownPerson(mx, userId, directIds)),
      shared: sharedIds.slice(0, SHARED_PEOPLE).map((userId) => knownPerson(mx, userId, groupIds)),
    };
  }, [mx, rooms, directs]);
};

export type DirectorySearch = { results: Person[]; loading: boolean; failed: boolean };

/**
 * The server's user directory for what was typed, asked about 300 ms after typing stops. Only
 * the latest answer counts; a failure leaves no results and `failed` set.
 */
export const useUserDirectory = (query: string): DirectorySearch => {
  const mx = useMatrixClient();
  const term = query.trim();
  const [state, setState] = useState<DirectorySearch & { term: string }>({
    term: '',
    results: [],
    loading: false,
    failed: false,
  });

  useEffect(() => {
    if (!term) return undefined;
    let current = true;
    const timer = window.setTimeout(() => {
      mx.searchUserDirectory({ term, limit: DIRECTORY_LIMIT }).then(
        ({ results }) => {
          if (!current) return;
          setState({
            term,
            loading: false,
            failed: false,
            results: results.map((result) => ({
              userId: result.user_id,
              name: result.display_name || getMxIdLocalPart(result.user_id) || result.user_id,
              avatarMxc: result.avatar_url || undefined,
            })),
          });
        },
        () => {
          if (current) setState({ term, results: [], loading: false, failed: true });
        }
      );
    }, DIRECTORY_DELAY_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [mx, term]);

  if (!term) return { results: [], loading: false, failed: false };
  // Until the answer for this term arrives, it is loading and earlier results stay out.
  if (state.term !== term) return { results: [], loading: true, failed: false };
  return state;
};
