import React, { useEffect, useMemo, useState } from 'react';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useAlive } from '../../../../hooks/useAlive';
import { readPowerLevel, usePowerLevels } from '../../../../hooks/usePowerLevels';
import {
  getPowerLevelTag,
  getPowers,
  usePowerLevelTags,
} from '../../../../hooks/usePowerLevelTags';
import { usePowerTagName } from '../../../../hooks/usePowerTagName';
import { useGetMemberPowerTag } from '../../../../hooks/useMemberPowerTag';
import { useMemberPowerCompare } from '../../../../hooks/useMemberPowerCompare';
import { useRoomCreators } from '../../../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../../../hooks/useRoomPermissions';
import { StateEvent } from '../../../../../types/matrix/room';
import { getMxIdLocalPart } from '../../../../utils/matrix';
import { getMemberDisplayName } from '../../../../utils/room';
import { afterLayersClose, ConfirmSheet, PickerSheet } from '../chrome';
import { failureKey } from '../data/native';
import { ADMIN_POWER, MODERATOR_POWER, ownPower } from '../data/roles';

/** A person's role in a room, and whether this account may change it. */
export const useMemberRole = (room: Room, userId: string): { name: string; canChange: boolean } => {
  const mx = useMatrixClient();
  const tagName = usePowerTagName();
  const powerLevels = usePowerLevels(room);
  const creators = useRoomCreators(room);
  const permissions = useRoomPermissions(creators, powerLevels);
  const { hasMorePower } = useMemberPowerCompare(creators, powerLevels);
  const tag = useGetMemberPowerTag(room, creators, powerLevels)(userId);
  const me = mx.getSafeUserId();

  return {
    name: tagName(tag.name),
    canChange:
      !creators.has(userId) &&
      permissions.stateEvent(StateEvent.RoomPowerLevels, me) &&
      (userId === me || hasMorePower(me, userId)),
  };
};

/** The role being given, before the question it may need. */
export type RoleChange = { userId: string; power: number };

/**
 * Gives a role, asking first where it cannot be taken back: lowering one's own, or raising
 * someone to one's own level. Every other choice is saved at once.
 */
export function RoleChangeSheet({
  room,
  change,
  onClose,
}: {
  room: Room;
  change?: RoleChange;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Keeps the words while the sheet slides out.
  const [shown, setShown] = useState(change);
  useEffect(() => {
    if (!change) return;
    setShown(change);
    setError(undefined);
  }, [change]);
  const demoting = (change ?? shown)?.userId === mx.getSafeUserId();

  const save = () => {
    if (!change || busy) return;
    setBusy(true);
    setError(undefined);
    mx.setPowerLevel(room.roomId, change.userId, change.power).then(
      () => {
        if (!alive()) return;
        setBusy(false);
        onClose();
      },
      (failure) => {
        if (!alive()) return;
        setBusy(false);
        setError(t(failureKey(failure)));
      }
    );
  };

  return (
    <ConfirmSheet
      open={!!change}
      title={demoting ? t('Pages.person.demote_title') : t('Pages.person.share_title')}
      text={demoting ? t('Pages.person.demote_text') : t('Pages.person.share_text')}
      action={demoting ? t('Pages.person.demote') : t('Pages.person.share')}
      busyAction={t('Phone.roomSettings.saving')}
      critical={demoting}
      busy={busy}
      error={error}
      onConfirm={save}
      onClose={() => !busy && onClose()}
    />
  );
}

/** Saves a role, or hands it to `ask` when it needs a question first. */
export const useGiveRole = (
  room: Room,
  ask: (change: RoleChange) => void,
  onError: (message: string | undefined) => void
) => {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const powerLevels = usePowerLevels(room);
  const creators = useRoomCreators(room);

  return (userId: string, power: number) => {
    onError(undefined);
    if (power === readPowerLevel.user(powerLevels, userId)) return;
    const me = mx.getSafeUserId();
    if (userId === me || power === ownPower(creators, powerLevels, me)) {
      afterLayersClose(() => ask({ userId, power }));
      return;
    }
    mx.setPowerLevel(room.roomId, userId, power).catch((failure) =>
      onError(t(failureKey(failure)))
    );
  };
};

/** The roles this account may give one person, as a radio sheet. */
export function RolePickerSheet({
  room,
  userId,
  onSelect,
  onClose,
}: {
  room: Room;
  /** The sheet is open while set. */
  userId?: string;
  onSelect: (userId: string, power: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const tagName = usePowerTagName();
  const powerLevels = usePowerLevels(room);
  const creators = useRoomCreators(room);
  const tags = usePowerLevelTags(room, powerLevels);
  const [shown, setShown] = useState(userId);
  useEffect(() => {
    if (userId) setShown(userId);
  }, [userId]);
  const person = userId ?? shown;
  const mine = ownPower(creators, powerLevels, mx.getSafeUserId());
  const current = readPowerLevel.user(powerLevels, person);

  const options = useMemo(() => {
    const everyone = readPowerLevel.user(powerLevels, undefined);
    return Array.from(
      new Set([ADMIN_POWER, MODERATOR_POWER, everyone, current, ...getPowers(tags)])
    )
      .filter((power) => power <= mine)
      .sort((a, b) => b - a)
      .map((power) => ({
        value: String(power),
        label: tagName(getPowerLevelTag(tags, power).name),
      }));
  }, [powerLevels, tags, current, mine, tagName]);

  const name = person
    ? getMemberDisplayName(room, person) ?? getMxIdLocalPart(person) ?? person
    : '';

  return (
    <PickerSheet
      open={!!userId}
      title={t('Phone.roles.role_of', { name })}
      options={options}
      selected={String(current)}
      onSelect={(value) => {
        onClose();
        if (person) onSelect(person, Number(value));
      }}
      onClose={onClose}
    />
  );
}
