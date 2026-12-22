/*
 * Removing a person from a space and its rooms: what to offer, in which order to do it and what
 * stays open afterwards. Pure: `readPlaces.ts` fills it from the account and the server.
 *
 * Matrix has no such operation. A space only lists rooms, so each one is its own request, and
 * someone removed from the space alone keeps reading and writing in every room.
 */

/** Who can enter without an invite: anyone, members of other places, or nobody. */
export type Door =
  | { rule: 'open' }
  | { rule: 'members'; of: readonly string[] }
  | { rule: 'invite' };

export type Presence = 'in' | 'invited' | 'asked' | 'out' | 'banned' | 'unknown';

/** A space or room, and what this account can do about the person there. */
export type Place = {
  id: string;
  /** Missing when neither the account nor the server gives a name. */
  name?: string;
  space: boolean;
  parent?: string;
  /** 0 for the space itself. */
  depth: number;
  door: Door;
  presence: Presence;
  /** This account is in it; otherwise nothing about the person can be read. */
  mine: boolean;
  /** One of this account's direct chats, which are never part of this. */
  direct: boolean;
  /** This account's role is above the person's here. */
  outranks: boolean;
  canRemove: boolean;
  canBlock: boolean;
};

export type LeftOutReason = 'no_permission' | 'outranked' | 'not_member' | 'unchecked' | 'direct';
export type LeftOut = { place: Place; why: LeftOutReason };

export type Step = { id: string; action: 'kick' | 'ban' };

export type TreeNode = { name?: string; space: boolean; children: readonly string[] };

const byName = (a: TreeNode | undefined, b: TreeNode | undefined) => {
  if (!a?.name || !b?.name) return Number(!a?.name) - Number(!b?.name);
  return a.name.localeCompare(b.name);
};

/** A space, its rooms by name, then its nested spaces with theirs, each once. */
export const collectPlaces = (
  rootId: string,
  read: (id: string) => TreeNode | undefined
): Array<{ id: string; parent?: string; depth: number }> => {
  const seen = new Set([rootId]);
  const found: Array<{ id: string; parent?: string; depth: number }> = [];
  const visit = (id: string, parent: string | undefined, depth: number) => {
    found.push({ id, parent, depth });
    const children = (read(id)?.children ?? []).filter((child) => {
      if (seen.has(child)) return false;
      seen.add(child);
      return true;
    });
    const isSpace = (child: string) => read(child)?.space === true;
    children.sort((a, b) => Number(isSpace(a)) - Number(isSpace(b)) || byName(read(a), read(b)));
    children.forEach((child) => visit(child, id, depth + 1));
  };
  visit(rootId, undefined, 0);
  return found;
};

const PRESENCE: Record<string, Presence> = {
  join: 'in',
  invite: 'invited',
  knock: 'asked',
  ban: 'banned',
};
export const presenceFrom = (membership: string | undefined): Presence =>
  (membership && PRESENCE[membership]) || 'out';

/** The door a room's join rules make. Asking to join still needs someone's yes. */
export const doorFrom = (joinRules: Record<string, unknown> | undefined): Door => {
  const rule = joinRules?.join_rule;
  if (rule === 'public') return { rule: 'open' };
  if (rule === 'restricted' || rule === 'knock_restricted') {
    const allow = Array.isArray(joinRules?.allow) ? joinRules.allow : [];
    const of = allow
      .map((condition) => condition?.room_id)
      .filter((id): id is string => typeof id === 'string');
    if (of.length > 0) return { rule: 'members', of };
  }
  return { rule: 'invite' };
};

const whyLeftOut = (place: Place): LeftOutReason | undefined => {
  if (!place.mine) return 'not_member';
  if (place.direct) return 'direct';
  if (place.presence === 'unknown') return 'unchecked';
  if (!place.canRemove) return 'no_permission';
  if (!place.outranks) return 'outranked';
  return undefined;
};

/** The places to offer, and those the person may stay in, with why. */
export const sortPlaces = (places: readonly Place[]): { targets: Place[]; left: LeftOut[] } => {
  const targets: Place[] = [];
  const left: LeftOut[] = [];
  places.forEach((place) => {
    if (place.presence === 'out' || place.presence === 'banned') return;
    const why = whyLeftOut(place);
    if (why) left.push({ place, why });
    else targets.push(place);
  });
  return { targets, left };
};

/**
 * The requests to send, in an order that leaves no way back in between: a place whose members
 * can enter another is closed before it. That puts the space ahead of the rooms open to it.
 */
export const orderedSteps = (places: readonly Place[], block: boolean): Step[] => {
  const byId = new Map(places.map((place) => [place.id, place]));
  const visited = new Set<string>();
  const steps: Step[] = [];
  const visit = (place: Place) => {
    if (visited.has(place.id)) return;
    visited.add(place.id);
    if (place.door.rule === 'members') {
      place.door.of.forEach((id) => {
        const door = byId.get(id);
        if (door) visit(door);
      });
    }
    steps.push({ id: place.id, action: block && place.canBlock ? 'ban' : 'kick' });
  };
  const spacesByDepth = places.filter(({ space }) => space).sort((a, b) => a.depth - b.depth);
  spacesByDepth.forEach(visit);
  places.forEach(visit);
  return steps;
};

// How sure it is that the person is, or can get, inside.
const NO = 0;
const MAYBE = 1;
const YES = 2;

/**
 * The removed places the person can enter again without an invite, given who is in what
 * afterwards. "Maybe" is a door that depends on a place this account can't see into.
 */
export const waysBack = (
  places: readonly Place[],
  removed: ReadonlySet<string>,
  blocked: ReadonlySet<string>
): { sure: string[]; maybe: string[] } => {
  const inside = new Map<string, number>(
    places.map(({ id, presence }) => {
      if (removed.has(id)) return [id, NO];
      if (presence === 'in' || presence === 'invited') return [id, YES];
      return [id, presence === 'unknown' ? MAYBE : NO];
    })
  );
  const reach = ({ id, door, presence }: Place): number => {
    if (blocked.has(id) || (presence === 'banned' && !removed.has(id))) return NO;
    if (door.rule === 'open') return YES;
    if (door.rule === 'invite') return NO;
    return Math.max(NO, ...door.of.map((from) => inside.get(from) ?? MAYBE));
  };
  const openMore = (): boolean =>
    places.reduce((changed, place) => {
      const level = reach(place);
      if (level <= (inside.get(place.id) ?? NO)) return changed;
      inside.set(place.id, level);
      return true;
    }, false);
  // Doors can lead through each other, so repeat until nothing new opens.
  while (openMore());
  const at = (level: number) =>
    places.filter(({ id }) => removed.has(id) && inside.get(id) === level).map(({ id }) => id);
  return { sure: at(YES), maybe: at(MAYBE) };
};

export const countPlaces = (
  places: readonly Pick<Place, 'space'>[]
): { spaces: number; rooms: number } => {
  const spaces = places.filter(({ space }) => space).length;
  return { spaces, rooms: places.length - spaces };
};
