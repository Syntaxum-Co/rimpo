import { describe, expect, it } from 'vitest';
import { IPowerLevels, PermissionLocation } from '../../../../hooks/usePowerLevels';
import {
  canResetPermissions,
  canSetPermission,
  ownPower,
  peopleWithPower,
  rolePowers,
  withDefaultPermissions,
  withPermission,
} from './roles';

const levels: IPowerLevels = {
  users_default: 0,
  users: { '@a:x': 100, '@b:x': 50, '@c:x': 75 },
  events: { 'm.room.name': 100, 'com.example.kept': 30, 'm.room.tombstone': 150 },
};

describe('phone roles', () => {
  it('lists Admin and Moderator always, and other roles only when someone has them', () => {
    expect(rolePowers([100, 50, 30, 0], levels)).toEqual([100, 75, 50]);
    expect(rolePowers([0], { users: {} })).toEqual([100, 50]);
  });

  it('puts creators above every number and leaves them out of the numbered roles', () => {
    const creators = new Set(['@a:x']);
    expect(ownPower(creators, levels, '@a:x')).toBe(Infinity);
    expect(ownPower(creators, levels, '@b:x')).toBe(50);
    expect(peopleWithPower(['@a:x', '@b:x', '@d:x'], creators, levels, 100)).toEqual([]);
    expect(peopleWithPower(['@a:x', '@b:x', '@d:x'], creators, levels, 0)).toEqual(['@d:x']);
  });

  it('never offers a change above the own level', () => {
    expect(canSetPermission(50, 50, 0)).toBe(true);
    expect(canSetPermission(50, 0, 100)).toBe(false);
    expect(canSetPermission(50, 100, 0)).toBe(false);
  });

  it('changes one permission without touching the original', () => {
    const next = withPermission(levels, { state: true, key: 'm.room.name' }, 50);
    expect(next.events?.['m.room.name']).toBe(50);
    expect(levels.events?.['m.room.name']).toBe(100);
    expect(next.users).toEqual(levels.users);
  });

  it('resets what is shown and keeps roles, unknown events and upgrades', () => {
    const shown: PermissionLocation[] = [
      { state: true, key: 'm.room.name' },
      { state: true, key: 'm.room.power_levels' },
      { state: true, key: 'org.matrix.msc3401.call.member' },
      { state: true, key: 'm.room.tombstone' },
      { action: true, key: 'ban' },
      { key: 'm.room.message' },
    ];
    const next = withDefaultPermissions({ ...levels, ban: 0 }, shown, false);
    expect(next.users).toEqual(levels.users);
    expect(next.ban).toBe(50);
    expect(next.events).toEqual({
      'm.room.name': 50,
      'm.room.power_levels': 100,
      'org.matrix.msc3401.call.member': 0,
      'm.room.message': 0,
      'com.example.kept': 30,
      'm.room.tombstone': 150,
    });
    expect(withDefaultPermissions(levels, shown, true).events?.['m.room.message']).toBe(50);
    expect(canResetPermissions(50, levels, shown)).toBe(false);
    expect(canResetPermissions(100, { ...levels, ban: 101 }, shown)).toBe(false);
    expect(canResetPermissions(Infinity, levels, shown)).toBe(true);
    expect(canResetPermissions(100, levels, shown.slice(0, 2))).toBe(true);
  });
});
