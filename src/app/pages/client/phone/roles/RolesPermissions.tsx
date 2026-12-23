import React, { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Room } from 'matrix-js-sdk';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useAlive } from '../../../../hooks/useAlive';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useRoom } from '../../../../hooks/useRoom';
import { useSpace } from '../../../../hooks/useSpace';
import { useRoomMembers } from '../../../../hooks/useRoomMembers';
import {
  getPermissionPower,
  IPowerLevels,
  PermissionLocation,
  readPowerLevel,
  usePowerLevels,
} from '../../../../hooks/usePowerLevels';
import {
  getPowerLevelTag,
  getPowers,
  usePowerLevelTags,
} from '../../../../hooks/usePowerLevelTags';
import { usePowerTagName } from '../../../../hooks/usePowerTagName';
import { useRoomCreators } from '../../../../hooks/useRoomCreators';
import { useRoomCreatorsTag } from '../../../../hooks/useRoomCreatorsTag';
import { useRoomPermissions } from '../../../../hooks/useRoomPermissions';
import { useMemberPowerCompare } from '../../../../hooks/useMemberPowerCompare';
import { Membership, StateEvent } from '../../../../../types/matrix/room';
import { usePermissionGroups as useRoomGroups } from '../../../../features/room-settings/permissions/usePermissionItems';
import { usePermissionGroups as useSpaceGroups } from '../../../../features/space-settings/permissions/usePermissionItems';
import type { PermissionGroup } from '../../../../features/common-settings/permissions';
import { UserAvatar } from '../../../../components/user-avatar';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../../utils/matrix';
import { getMemberAvatarMxc, getMemberDisplayName } from '../../../../utils/room';
import { nameInitials } from '../../../../utils/common';
import {
  BottomSheet,
  ConfirmSheet,
  EmptyState,
  FormScreen,
  ListRow,
  Notice,
  PhoneAvatar,
  PickerSheet,
  Section,
  TextField,
  ValueRow,
} from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { failureKey } from '../data/native';
import { parentOfRoles } from '../data/roomInfo';
import {
  ADMIN_POWER,
  canResetPermissions,
  canSetPermission,
  MODERATOR_POWER,
  ownPower,
  peopleWithPower,
  rolePowers,
  withDefaultPermissions,
  withPermission,
} from '../data/roles';
import { RowIcon } from '../settings/common';
import { RoleChange, RoleChangeSheet, RolePickerSheet, useGiveRole } from './MemberRole';
import * as formCss from '../chrome/forms.css';

const NEW_MEMBERS: PermissionLocation = { user: true };
// A search is quicker than a longer list.
const PEOPLE_SHOWN = 30;

/** What an open sheet is about. The creators' role is a list to look at, without a number. */
type Role = number | 'creators';
type Sheet =
  | { kind: 'role'; role: Role }
  | { kind: 'give'; power: number }
  | { kind: 'permission'; name: string; location: PermissionLocation }
  | { kind: 'reset' };

/** The value while there is one, and the last one while a sheet slides out. */
const useLast = <T,>(value: T | undefined): T | undefined => {
  const [last, setLast] = useState(value);
  useEffect(() => {
    if (value !== undefined) setLast(value);
  }, [value]);
  return value ?? last;
};

function PersonRow({
  room,
  userId,
  onClick,
}: {
  room: Room;
  userId: string;
  onClick?: () => void;
}) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const name = getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId;
  const mxc = getMemberAvatarMxc(room, userId);
  return (
    <ListRow
      height={56}
      leading={
        <PhoneAvatar size={36} shape="circle">
          <UserAvatar
            userId={userId}
            src={
              mxc ? mxcUrlToHttp(mx, mxc, authenticated, 96, 96, 'crop') ?? undefined : undefined
            }
            renderFallback={() => nameInitials(name)}
          />
        </PhoneAvatar>
      }
      title={name}
      subtitle={userId}
      onClick={onClick}
    />
  );
}

/**
 * Who has which role, and what each role may do. The same rows as desktop's Permissions, but
 * each choice is saved on its own. Rows above the account's own level only show their value;
 * the server decides either way.
 */
function RolesPermissions({ room, groups }: { room: Room; groups: PermissionGroup[] }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const { pathname } = useLocation();
  const back = usePhoneBack(parentOfRoles(pathname));
  const tagName = usePowerTagName();
  const powerLevels = usePowerLevels(room);
  const tags = usePowerLevelTags(room, powerLevels);
  const creators = useRoomCreators(room);
  const creatorsTag = useRoomCreatorsTag();
  const permissions = useRoomPermissions(creators, powerLevels);
  const { hasMorePower } = useMemberPowerCompare(creators, powerLevels);
  const members = useRoomMembers(mx, room.roomId);
  const isSpace = room.isSpaceRoom();

  const [sheet, setSheet] = useState<Sheet>();
  const [person, setPerson] = useState<string>();
  const [change, setChange] = useState<RoleChange>();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [resetError, setResetError] = useState<string>();
  const closeSheet = useCallback(() => setSheet(undefined), []);
  const giveRole = useGiveRole(room, setChange, setError);

  const me = mx.getSafeUserId();
  const mine = ownPower(creators, powerLevels, me);
  const canEdit = permissions.stateEvent(StateEvent.RoomPowerLevels, me);
  const everyone = readPowerLevel.user(powerLevels, undefined);

  const people = useMemo(
    () =>
      members
        .filter(
          ({ membership }) => membership === Membership.Join || membership === Membership.Invite
        )
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(({ userId }) => userId),
    [members]
  );
  const withRole = (role: Role) =>
    role === 'creators'
      ? people.filter((userId) => creators.has(userId))
      : peopleWithPower(people, creators, powerLevels, role);
  const roleName = (role: Role) =>
    tagName(role === 'creators' ? creatorsTag.name : getPowerLevelTag(tags, role).name);
  const roles: Role[] = [
    ...(creators.size > 0 ? (['creators'] as const) : []),
    ...rolePowers(getPowers(tags), powerLevels),
  ];

  const choices = useMemo(
    () =>
      Array.from(new Set([ADMIN_POWER, MODERATOR_POWER, everyone, ...getPowers(tags)]))
        .filter((power) => power >= everyone)
        .sort((a, b) => b - a),
    [tags, everyone]
  );
  const permissionName = (power: number) => {
    if (power <= everyone) return t('Phone.roles.everyone');
    const name = tagName(getPowerLevelTag(tags, power).name);
    return power >= choices[0] ? name : `${name} ${t('Pages.manage.and_above')}`;
  };

  const send = (next: IPowerLevels) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mx.sendStateEvent(room.roomId, StateEvent.RoomPowerLevels as any, next);

  const savePermission = (location: PermissionLocation, power: number) => {
    setSheet(undefined);
    setError(undefined);
    if (busy || power === getPermissionPower(powerLevels, location)) return;
    setBusy(true);
    send(withPermission(powerLevels, location, power)).then(
      () => alive() && setBusy(false),
      (failure) => {
        if (!alive()) return;
        setBusy(false);
        setError(t(failureKey(failure)));
      }
    );
  };

  const locations = useMemo(
    () => [NEW_MEMBERS, ...groups.flatMap((group) => group.items.map((item) => item.location))],
    [groups]
  );
  const reset = () => {
    setBusy(true);
    setResetError(undefined);
    send(withDefaultPermissions(powerLevels, locations, isSpace)).then(
      () => {
        if (!alive()) return;
        setBusy(false);
        setSheet(undefined);
      },
      (failure) => {
        if (!alive()) return;
        setBusy(false);
        setResetError(t(failureKey(failure)));
      }
    );
  };

  const permissionRow = (
    name: string,
    location: PermissionLocation,
    value: string,
    leading?: ReactNode
  ) => (
    <ValueRow
      key={name}
      leading={leading}
      title={name}
      value={value}
      onClick={
        canEdit && getPermissionPower(powerLevels, location) <= mine
          ? () => setSheet({ kind: 'permission', name, location })
          : undefined
      }
    />
  );

  const shown = useLast(sheet);
  const role = shown?.kind === 'role' ? shown.role : undefined;
  const give = shown?.kind === 'give' ? shown.power : undefined;
  const permission = shown?.kind === 'permission' ? shown : undefined;
  const permissionPower = permission ? getPermissionPower(powerLevels, permission.location) : 0;

  const needle = query.trim().toLowerCase();
  const candidates =
    give === undefined
      ? []
      : people.filter(
          (userId) =>
            !creators.has(userId) &&
            userId !== me &&
            hasMorePower(me, userId) &&
            readPowerLevel.user(powerLevels, userId) !== give &&
            (!needle ||
              userId.toLowerCase().includes(needle) ||
              (getMemberDisplayName(room, userId) ?? '').toLowerCase().includes(needle))
        );

  return (
    <FormScreen title={t('Phone.roles.title')} onBack={back}>
      {error && <Notice>{error}</Notice>}
      <Section title={t('Pages.manage.roles')}>
        {roles.map((item) => {
          const holders = withRole(item);
          return (
            <ValueRow
              key={item}
              leading={
                <RowIcon src={item === MODERATOR_POWER ? Icons.ShieldCheck : Icons.ShieldUser} />
              }
              title={roleName(item)}
              value={
                holders.length > 0
                  ? t('Phone.room.members', { count: holders.length })
                  : t('Phone.roles.nobody')
              }
              onClick={() => setSheet({ kind: 'role', role: item })}
            />
          );
        })}
        {permissionRow(
          t('Pages.manage.default_role'),
          NEW_MEMBERS,
          tagName(getPowerLevelTag(tags, everyone).name),
          <RowIcon src={Icons.User} />
        )}
        {isSpace && <p className={formCss.sectionNote}>{t('Phone.roles.space_note')}</p>}
      </Section>
      {groups.map((group) => (
        <Section key={group.name} title={group.name}>
          {group.items.map((item) =>
            permissionRow(
              item.name,
              item.location,
              permissionName(getPermissionPower(powerLevels, item.location))
            )
          )}
        </Section>
      ))}
      {canEdit && canResetPermissions(mine, powerLevels, locations) && (
        <Section>
          <ListRow
            height={56}
            critical
            leading={<RowIcon src={Icons.Refresh} />}
            title={t('Phone.roles.reset')}
            onClick={() => {
              setResetError(undefined);
              setSheet({ kind: 'reset' });
            }}
          />
        </Section>
      )}

      <BottomSheet
        open={sheet?.kind === 'role'}
        onClose={closeSheet}
        title={role === undefined ? undefined : roleName(role)}
      >
        {role !== undefined &&
          withRole(role).map((userId) => (
            <PersonRow
              key={userId}
              room={room}
              userId={userId}
              onClick={
                canEdit && !creators.has(userId) && (userId === me || hasMorePower(me, userId))
                  ? () => {
                      setSheet(undefined);
                      setPerson(userId);
                    }
                  : undefined
              }
            />
          ))}
        {role !== undefined && withRole(role).length === 0 && (
          <p className={formCss.sectionNote}>{t('Phone.roles.nobody')}</p>
        )}
        {typeof role === 'number' && canEdit && role <= mine && (
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.UserPlus} />}
            title={t('Phone.roles.give')}
            onClick={() => {
              setQuery('');
              setSheet({ kind: 'give', power: role });
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet
        open={sheet?.kind === 'give'}
        onClose={closeSheet}
        title={give === undefined ? undefined : roleName(give)}
      >
        <TextField label={t('Room.members.search')} value={query} onChange={setQuery} verbatim />
        {candidates.slice(0, PEOPLE_SHOWN).map((userId) => (
          <PersonRow
            key={userId}
            room={room}
            userId={userId}
            onClick={() => {
              setSheet(undefined);
              if (give !== undefined) giveRole(userId, give);
            }}
          />
        ))}
        {candidates.length === 0 && (
          <EmptyState
            compact
            icon={Icons.User}
            title={t('Phone.roles.no_one')}
            text={t('Phone.roles.no_one_text')}
          />
        )}
      </BottomSheet>

      <PickerSheet
        open={sheet?.kind === 'permission'}
        title={permission?.name ?? ''}
        options={Array.from(new Set([...choices, permissionPower]))
          .filter((power) => canSetPermission(mine, permissionPower, power))
          .sort((a, b) => b - a)
          .map((power) => ({
            value: String(power),
            label:
              permission?.location === NEW_MEMBERS
                ? tagName(getPowerLevelTag(tags, power).name)
                : permissionName(power),
          }))}
        selected={String(permissionPower)}
        onSelect={(value) => permission && savePermission(permission.location, Number(value))}
        onClose={closeSheet}
      />
      <RolePickerSheet
        room={room}
        userId={person}
        onSelect={giveRole}
        onClose={() => setPerson(undefined)}
      />
      <RoleChangeSheet room={room} change={change} onClose={() => setChange(undefined)} />
      <ConfirmSheet
        open={sheet?.kind === 'reset'}
        title={t('Phone.roles.reset_title')}
        text={t('Phone.roles.reset_text')}
        action={t('Phone.roles.reset')}
        busyAction={t('Phone.roomSettings.saving')}
        critical
        busy={busy}
        error={resetError}
        onConfirm={reset}
        onClose={() => !busy && closeSheet()}
      />
    </FormScreen>
  );
}

/** Roles and permissions of a room, pushed from Room settings. */
export function RoomRoles() {
  return <RolesPermissions room={useRoom()} groups={useRoomGroups()} />;
}

/** Roles and permissions of a space, pushed from its lobby. */
export function SpaceRoles() {
  return <RolesPermissions room={useSpace()} groups={useSpaceGroups()} />;
}
