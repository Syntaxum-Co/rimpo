import { useState } from 'react';
import { Room } from 'matrix-js-sdk';
import { useAlive } from '../../hooks/useAlive';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { usePowerLevels } from '../../hooks/usePowerLevels';
import { useRoomCreators } from '../../hooks/useRoomCreators';
import { useRoomMembers } from '../../hooks/useRoomMembers';
import { useRoomPermissions } from '../../hooks/useRoomPermissions';
import { failureKey, FailureKey } from '../../pages/client/phone/data/native';
import { matchesPerson, Person } from '../../pages/client/phone/data/people';
import { getMemberAvatarMxc, getMemberDisplayName } from '../../utils/room';
import { useWorkSources } from './useWorkSources';
import { MAX_WORK_SOURCES, WORK_SOURCES_EVENT, workSourcesProtected } from './workSources';

const SUGGESTIONS = 5;

/**
 * What the settings show and change about the accounts a room trusts for work notices. The
 * homeserver decides who may change them; `canEdit` only says what to offer.
 */
export const useWorkSourcesEditor = (room: Room) => {
  const mx = useMatrixClient();
  const alive = useAlive();
  const members = useRoomMembers(mx, room.roomId);
  const powerLevels = usePowerLevels(room);
  const permissions = useRoomPermissions(useRoomCreators(room), powerLevels);
  const accounts = useWorkSources(room);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<FailureKey>();

  const canEdit =
    workSourcesProtected(powerLevels) &&
    permissions.stateEvent(WORK_SOURCES_EVENT, mx.getSafeUserId());

  const person = (userId: string): Person => ({
    userId,
    name: getMemberDisplayName(room, userId) ?? userId,
    avatarMxc: getMemberAvatarMxc(room, userId),
  });

  /** Members of the room that can still be named. */
  const others =
    canEdit && accounts.length < MAX_WORK_SOURCES
      ? members.filter(
          ({ userId, membership }) =>
            membership === 'join' && userId !== mx.getUserId() && !accounts.includes(userId)
        )
      : [];
  const suggestions = (query: string): Person[] =>
    others
      .map(({ userId }) => person(userId))
      .filter((candidate) => matchesPerson(candidate, query))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, SUGGESTIONS);

  const save = async (userId: string, next: string[]) => {
    if (busy) return;
    setBusy(userId);
    setError(undefined);
    try {
      await mx.sendStateEvent(
        room.roomId,
        WORK_SOURCES_EVENT as never,
        {
          version: 1,
          accounts: next,
        } as never
      );
    } catch (failure) {
      if (alive()) setError(failureKey(failure));
    } finally {
      if (alive()) setBusy(undefined);
    }
  };

  return {
    /** Nothing to say to someone who can't name accounts in a room that has none. */
    shown: canEdit || accounts.length > 0,
    canEdit,
    accounts: accounts.map(person),
    suggestions,
    /** There are more people than the suggestions show at once. */
    searchable: others.length > SUGGESTIONS,
    busy,
    error,
    trust: (userId: string) => save(userId, [...accounts, userId]),
    distrust: (userId: string) =>
      save(
        userId,
        accounts.filter((account) => account !== userId)
      ),
  };
};
