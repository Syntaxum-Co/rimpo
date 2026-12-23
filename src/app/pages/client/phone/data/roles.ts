import {
  applyPermissionPower,
  getPermissionPower,
  IPowerLevels,
  PermissionLocation,
  readPowerLevel,
} from '../../../../hooks/usePowerLevels';
import { StateEvent } from '../../../../../types/matrix/room';

export const ADMIN_POWER = 100;
export const MODERATOR_POWER = 50;

/** The creators of newer rooms stand above every number, and their role cannot be changed. */
export const ownPower = (
  creators: Set<string>,
  powerLevels: IPowerLevels,
  userId: string
): number => (creators.has(userId) ? Infinity : readPowerLevel.user(powerLevels, userId));

/** The roles worth a row: Admin and Moderator always, then any other the room uses or names. */
export const rolePowers = (powers: number[], powerLevels: IPowerLevels): number[] => {
  const everyone = readPowerLevel.user(powerLevels, undefined);
  const given = Object.values(powerLevels.users ?? {});
  return Array.from(new Set([ADMIN_POWER, MODERATOR_POWER, ...powers, ...given]))
    .filter((power) => typeof power === 'number' && power !== everyone)
    .filter((power) => power === ADMIN_POWER || power === MODERATOR_POWER || given.includes(power))
    .sort((a, b) => b - a);
};

/** Who of `members` has this role; creators are apart. */
export const peopleWithPower = (
  members: string[],
  creators: Set<string>,
  powerLevels: IPowerLevels,
  power: number
): string[] =>
  members.filter(
    (userId) => !creators.has(userId) && readPowerLevel.user(powerLevels, userId) === power
  );

/** The server refuses raising or lowering anything above one's own level. */
export const canSetPermission = (mine: number, current: number, next: number): boolean =>
  current <= mine && next <= mine;

export const withPermission = (
  powerLevels: IPowerLevels,
  location: PermissionLocation,
  power: number
): IPowerLevels => applyPermissionPower(structuredClone(powerLevels), location, power);

const DEFAULT_STATE: Record<string, number> = {
  [StateEvent.RoomPowerLevels]: ADMIN_POWER,
  [StateEvent.RoomHistoryVisibility]: ADMIN_POWER,
  [StateEvent.RoomEncryption]: ADMIN_POWER,
  [StateEvent.RoomServerAcl]: ADMIN_POWER,
  // Everyone may join the room's call, as in rooms the app creates.
  [StateEvent.GroupCallMemberPrefix]: 0,
};

const defaultPermission = (location: PermissionLocation, space: boolean): number => {
  if ('user' in location) return 0;
  if ('action' in location) return location.key === 'invite' ? 0 : MODERATOR_POWER;
  if ('notification' in location) return MODERATOR_POWER;
  if ('state' in location) return DEFAULT_STATE[location.key ?? ''] ?? MODERATOR_POWER;
  // Nobody writes in a space itself.
  return space ? MODERATOR_POWER : 0;
};

const isReset = (location: PermissionLocation) => location.key !== StateEvent.RoomTombstone;

/**
 * The permissions of a new room, with the people's roles and anything not shown here kept.
 * Upgrading is left alone: newer room versions keep it for the creators.
 */
export const withDefaultPermissions = (
  powerLevels: IPowerLevels,
  locations: PermissionLocation[],
  space: boolean
): IPowerLevels =>
  locations
    .filter(isReset)
    .reduce(
      (next, location) => applyPermissionPower(next, location, defaultPermission(location, space)),
      structuredClone(powerLevels)
    );

/** Resetting touches every permission, so each must be within one's own level. */
export const canResetPermissions = (
  mine: number,
  powerLevels: IPowerLevels,
  locations: PermissionLocation[]
): boolean =>
  mine >= ADMIN_POWER &&
  locations.filter(isReset).every((location) => getPermissionPower(powerLevels, location) <= mine);
