import { useEffect, useMemo, useState } from 'react';
import type { Room } from 'matrix-js-sdk';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useRoomLabel } from '../../pages/client/phone/hooks/useRoomLabel';
import type { ManagedAgent } from './agentManagerApi';
import { worksInEncryptedRooms } from './managedAgent';

/**
 * Rooms an agent can be given: joined and not spaces. Encrypted ones only if the agent works in
 * them: without its own device it could neither read nor answer there.
 */
const eligible = (room: Room, encrypted: boolean): boolean =>
  room.getMyMembership() === 'join' &&
  !room.isSpaceRoom() &&
  (encrypted || !room.hasEncryptionStateEvent());

/**
 * Rooms the agent could answer in: eligible rooms its account is in too, plus those it already
 * has, the saved ones first (toggling a room does not move it). Members load lazily, so the
 * eligible rooms' members are fetched once first.
 */
export const useRoomCandidates = (agent: ManagedAgent, saved: ManagedAgent): string[] => {
  const mx = useMatrixClient();
  const label = useRoomLabel();
  const [loaded, setLoaded] = useState(0);
  const account = agent.matrix_user_id;
  const encrypted = worksInEncryptedRooms(agent);
  const enabled = Object.keys(agent.rooms);
  const first = Object.keys(saved.rooms);

  useEffect(() => {
    let alive = true;
    Promise.allSettled(
      mx
        .getRooms()
        .filter((room) => eligible(room, encrypted))
        .map((room) => room.loadMembersIfNeeded())
    ).then(() => {
      if (alive) setLoaded((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [mx, encrypted]);

  return useMemo(() => {
    const ids = new Set(enabled);
    if (account) {
      mx.getRooms()
        .filter(
          (room) => eligible(room, encrypted) && room.getMember(account)?.membership === 'join'
        )
        .forEach((room) => ids.add(room.roomId));
    }
    // The saved rooms first, then the others, each by name.
    const on = new Set(first);
    return [...ids].sort(
      (a, b) => Number(on.has(b)) - Number(on.has(a)) || label(a).localeCompare(label(b))
    );
    // `enabled` is a fresh array each render; its contents are what matter. `loaded` re-reads
    // the rooms once their members are in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mx, account, encrypted, enabled.join(','), first.join(','), label, loaded]);
};
