import { describe, expect, it } from 'vitest';
import {
  collectPlaces,
  countPlaces,
  Door,
  doorFrom,
  orderedSteps,
  Place,
  presenceFrom,
  sortPlaces,
  TreeNode,
  waysBack,
} from './plan';

const place = (id: string, over: Partial<Place> = {}): Place => ({
  id,
  name: id,
  space: false,
  depth: 1,
  parent: 'team',
  door: { rule: 'invite' },
  presence: 'in',
  mine: true,
  direct: false,
  outranks: true,
  canRemove: true,
  canBlock: true,
  ...over,
});
const space = (id: string, over: Partial<Place> = {}) => place(id, { space: true, ...over });
const membersOf = (...of: string[]): Door => ({ rule: 'members', of });
const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id);

describe('collectPlaces', () => {
  const tree: Record<string, TreeNode> = {
    team: { name: 'Team', space: true, children: ['ops', 'zeta', 'alpha', 'gone'] },
    ops: { name: 'Ops', space: true, children: ['infra', 'alpha', 'team'] },
    alpha: { name: 'alpha', space: false, children: [] },
    zeta: { name: 'zeta', space: false, children: [] },
    infra: { name: 'infra', space: false, children: [] },
  };

  it('lists the space, its rooms, then nested spaces with theirs', () => {
    expect(collectPlaces('team', (id) => tree[id])).toEqual([
      { id: 'team', parent: undefined, depth: 0 },
      { id: 'alpha', parent: 'team', depth: 1 },
      { id: 'zeta', parent: 'team', depth: 1 },
      { id: 'gone', parent: 'team', depth: 1 },
      { id: 'ops', parent: 'team', depth: 1 },
      { id: 'infra', parent: 'ops', depth: 2 },
    ]);
  });

  it('visits each place once, even when spaces contain each other', () => {
    const loop: Record<string, TreeNode> = {
      a: { name: 'a', space: true, children: ['b'] },
      b: { name: 'b', space: true, children: ['a', 'b'] },
    };
    expect(ids(collectPlaces('a', (id) => loop[id]))).toEqual(['a', 'b']);
  });
});

describe('presenceFrom', () => {
  it('reads what the server says about the person', () => {
    expect(presenceFrom('join')).toBe('in');
    expect(presenceFrom('invite')).toBe('invited');
    expect(presenceFrom('knock')).toBe('asked');
    expect(presenceFrom('ban')).toBe('banned');
    expect(presenceFrom('leave')).toBe('out');
    expect(presenceFrom(undefined)).toBe('out');
  });
});

describe('doorFrom', () => {
  it('reads who can enter without an invite', () => {
    expect(doorFrom({ join_rule: 'public' })).toEqual({ rule: 'open' });
    expect(doorFrom({ join_rule: 'invite' })).toEqual({ rule: 'invite' });
    expect(doorFrom({ join_rule: 'knock' })).toEqual({ rule: 'invite' });
    expect(doorFrom(undefined)).toEqual({ rule: 'invite' });
    const allow = [{ type: 'm.room_membership', room_id: 'team' }, { type: 'other' }, null];
    expect(doorFrom({ join_rule: 'restricted', allow })).toEqual(membersOf('team'));
    expect(doorFrom({ join_rule: 'knock_restricted', allow })).toEqual(membersOf('team'));
    expect(doorFrom({ join_rule: 'restricted' })).toEqual({ rule: 'invite' });
  });
});

describe('sortPlaces', () => {
  it('offers only places the person is in and the account can act on', () => {
    const { targets, left } = sortPlaces([
      space('team'),
      place('general'),
      place('invited', { presence: 'invited' }),
      place('asked', { presence: 'asked' }),
      place('never', { presence: 'out' }),
      place('blocked already', { presence: 'banned' }),
      place('no power', { canRemove: false, outranks: false }),
      place('a peer', { outranks: false }),
      place('elsewhere', { mine: false, presence: 'unknown' }),
      place('no answer', { presence: 'unknown' }),
      place('chat', { direct: true }),
    ]);
    expect(ids(targets)).toEqual(['team', 'general', 'invited', 'asked']);
    expect(left.map(({ place: { id }, why }) => [id, why])).toEqual([
      ['no power', 'no_permission'],
      ['a peer', 'outranked'],
      ['elsewhere', 'not_member'],
      ['no answer', 'unchecked'],
      ['chat', 'direct'],
    ]);
  });
});

describe('orderedSteps', () => {
  it('closes the space before the rooms its members can enter', () => {
    const places = [
      place('general', { door: membersOf('ops') }),
      space('ops', { door: membersOf('team') }),
      space('team', { depth: 0 }),
      place('random'),
    ];
    expect(ids(orderedSteps(places, false))).toEqual(['team', 'ops', 'general', 'random']);
  });

  it('closes a room first when it lets people into another', () => {
    const places = [place('annex', { door: membersOf('hall') }), place('hall')];
    expect(ids(orderedSteps(places, false))).toEqual(['hall', 'annex']);
  });

  it('keeps every place once when rooms let each other in', () => {
    const places = [
      place('a', { door: membersOf('b') }),
      place('b', { door: membersOf('a', 'elsewhere') }),
    ];
    expect(ids(orderedSteps(places, false)).sort()).toEqual(['a', 'b']);
  });

  it('blocks where allowed and only removes elsewhere', () => {
    const places = [space('team'), place('general', { canBlock: false })];
    expect(orderedSteps(places, true)).toEqual([
      { id: 'team', action: 'ban' },
      { id: 'general', action: 'kick' },
    ]);
    expect(orderedSteps(places, false).map(({ action }) => action)).toEqual(['kick', 'kick']);
  });
});

describe('waysBack', () => {
  const removed = (...list: string[]) => new Set(list);
  const none = new Set<string>();

  it('finds nothing when every door is closed', () => {
    const places = [space('team'), place('general', { door: membersOf('team') })];
    expect(waysBack(places, removed('team', 'general'), none)).toEqual({ sure: [], maybe: [] });
  });

  it('finds the rooms a space left open lets them back into', () => {
    const places = [space('team'), place('general', { door: membersOf('team') }), place('random')];
    expect(waysBack(places, removed('general', 'random'), none).sure).toEqual(['general']);
  });

  it('follows open doors through other places', () => {
    const places = [
      space('team', { door: { rule: 'open' } }),
      place('general', { door: membersOf('team') }),
    ];
    expect(waysBack(places, removed('team', 'general'), none).sure).toEqual(['team', 'general']);
    // Blocked from the space, neither door works.
    expect(waysBack(places, removed('team', 'general'), removed('team')).sure).toEqual([]);
  });

  it('follows them the long way round when places let each other in', () => {
    const places = [
      place('b', { door: membersOf('a') }),
      place('a', { door: membersOf('b', 'street') }),
      place('street', { door: { rule: 'open' }, presence: 'out' }),
    ];
    expect(waysBack(places, removed('a', 'b'), none).sure).toEqual(['b', 'a']);
  });

  it('counts a pending invite as a way in, and a ban as none', () => {
    const door = membersOf('team');
    const general = place('general', { door });
    expect(
      waysBack([space('team', { presence: 'invited' }), general], removed('general'), none).sure
    ).toEqual(['general']);
    expect(
      waysBack(
        [space('team', { presence: 'banned', door: { rule: 'open' } }), general],
        removed('general'),
        none
      ).sure
    ).toEqual([]);
  });

  it('only says maybe when a door depends on somewhere it can’t see', () => {
    const places = [
      space('other', { mine: false, presence: 'unknown' }),
      place('general', { door: membersOf('other') }),
      place('random', { door: membersOf('nowhere listed') }),
    ];
    expect(waysBack(places, removed('general', 'random'), none)).toEqual({
      sure: [],
      maybe: ['general', 'random'],
    });
  });
});

describe('countPlaces', () => {
  it('counts spaces and rooms apart', () => {
    expect(countPlaces([space('team'), place('a'), place('b')])).toEqual({ spaces: 1, rooms: 2 });
  });
});
