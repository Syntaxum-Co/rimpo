import { MatrixClient, MatrixError, Room } from 'matrix-js-sdk';
import { AccountDataEvent } from '../../../types/matrix/accountData';
import { Membership, RoomType, StateEvent } from '../../../types/matrix/room';
import { getPowersLevelFromMatrixEvent, readPowerLevel } from '../../hooks/usePowerLevels';
import { getRoomCreatorsForRoomId } from '../../hooks/useRoomCreators';
import { getRoomPermissionsAPI } from '../../hooks/useRoomPermissions';
import {
  getAccountData,
  getMDirects,
  getSpaceChildren,
  getStateEvent,
  isSpace,
} from '../../utils/room';
import { collectPlaces, Door, doorFrom, Place, Presence, presenceFrom, TreeNode } from './plan';
import { Problem } from './run';

/*
 * Fills the plan from the account's rooms and the server. Nothing here decides: the server
 * accepts or refuses each request by its own copy of the permissions.
 */

/** How long to wait for an answer before saying there was none. */
const ANSWER_MS = 30 * 1000;
/** Membership reads at the same time; they are small, and a space can hold many rooms. */
const PARALLEL_READS = 6;
const HIERARCHY_PAGE = 100;
const HIERARCHY_PAGES = 10;

class NoAnswerError extends Error {}

export const withDeadline = <T>(request: Promise<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new NoAnswerError()), ANSWER_MS);
    request.then(resolve, reject).finally(() => window.clearTimeout(timer));
  });

const retryAfter = (error: MatrixError): number | undefined => {
  try {
    return error.getRetryAfterMs() ?? undefined;
  } catch {
    return undefined; // a header the SDK can't read
  }
};

/** What went wrong with a request, in the terms the dialog explains. */
export const explainError = (error: unknown): Problem => {
  if (error instanceof NoAnswerError) return { reason: 'no_answer' };
  if (error instanceof MatrixError) {
    if (error.errcode === 'M_LIMIT_EXCEEDED' || error.httpStatus === 429) {
      return { reason: 'busy', retryAfterMs: retryAfter(error) };
    }
    if (error.errcode === 'M_FORBIDDEN' || error.httpStatus === 403) return { reason: 'forbidden' };
    return { reason: 'other' };
  }
  if (error instanceof TypeError || (error instanceof Error && error.name === 'ConnectionError')) {
    return { reason: 'network' };
  }
  return { reason: 'other' };
};

/**
 * The person's membership as the server has it. The account's own copy only loads a room's
 * members once the room was opened, so it can't tell.
 */
export const readMembership = async (
  mx: MatrixClient,
  roomId: string,
  userId: string
): Promise<string | undefined> => {
  try {
    const content = await withDeadline(mx.getStateEvent(roomId, StateEvent.RoomMember, userId));
    return typeof content.membership === 'string' ? content.membership : undefined;
  } catch (error) {
    // Never been there.
    if (error instanceof MatrixError && error.errcode === 'M_NOT_FOUND') return undefined;
    throw error;
  }
};

const joinedRoom = (mx: MatrixClient, id: string): Room | undefined => {
  const room = mx.getRoom(id);
  return room?.getMyMembership() === Membership.Join ? room : undefined;
};

type Listed = TreeNode & { door: Door };

/** Names, kinds and children of the places this account is not in, where the server tells. */
const readListed = async (mx: MatrixClient, spaceId: string): Promise<Map<string, Listed>> => {
  const listed = new Map<string, Listed>();
  let from: string | undefined;
  try {
    for (let page = 0; page < HIERARCHY_PAGES; page += 1) {
      // Each page needs the token of the one before.
      // eslint-disable-next-line no-await-in-loop
      const answer = await withDeadline(
        mx.getRoomHierarchy(spaceId, HIERARCHY_PAGE, undefined, false, from)
      );
      answer.rooms.forEach((room) =>
        listed.set(room.room_id, {
          name: room.name || room.canonical_alias,
          space: room.room_type === RoomType.Space,
          children: room.children_state
            .filter(({ content }) => Array.isArray(content?.via))
            .map(({ state_key: child }) => child),
          door: doorFrom({ join_rule: room.join_rule }),
        })
      );
      from = answer.next_batch;
      if (!from) break;
    }
  } catch {
    // Without it, those places are counted rather than named.
  }
  return listed;
};

const readPlace = async (
  mx: MatrixClient,
  userId: string,
  directs: ReadonlySet<string>,
  room: Room,
  position: Pick<Place, 'parent' | 'depth'>
): Promise<Place> => {
  const me = mx.getSafeUserId();
  const creators = getRoomCreatorsForRoomId(mx, room.roomId);
  const powers = getPowersLevelFromMatrixEvent(getStateEvent(room, StateEvent.RoomPowerLevels));
  const permissions = getRoomPermissionsAPI(creators, powers);
  const power = (id: string) => (creators.has(id) ? Infinity : readPowerLevel.user(powers, id));
  let presence: Presence;
  try {
    presence = presenceFrom(await readMembership(mx, room.roomId, userId));
  } catch {
    presence = 'unknown';
  }
  return {
    ...position,
    id: room.roomId,
    name: room.name,
    space: isSpace(room),
    door: doorFrom(getStateEvent(room, StateEvent.RoomJoinRules)?.getContent()),
    presence,
    mine: true,
    direct: directs.has(room.roomId),
    outranks: power(me) > power(userId),
    canRemove: permissions.action('kick', me),
    canBlock: permissions.action('ban', me),
  };
};

const mapInParallel = async <T, R>(items: readonly T[], read: (item: T) => Promise<R>) => {
  const results: R[] = new Array(items.length);
  let next = 0;
  const work = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      // Each worker takes the next item when it is free.
      // eslint-disable-next-line no-await-in-loop
      results[index] = await read(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL_READS, items.length) }, work));
  return results;
};

export type PlacesRead = {
  /** The space and everything in it, nested spaces included. */
  places: Place[];
  /** Places outside it whose members can enter some of its rooms. */
  doors: Place[];
};

/** Everything in a space, and where in it the person is. */
export const readPlaces = async (
  mx: MatrixClient,
  spaceId: string,
  userId: string
): Promise<PlacesRead> => {
  const directEvent = getAccountData(mx, AccountDataEvent.Direct);
  const directs = directEvent ? getMDirects(directEvent) : new Set<string>();

  const own = (id: string): TreeNode | undefined => {
    const room = joinedRoom(mx, id);
    if (!room) return undefined;
    const space = isSpace(room);
    return { name: room.name, space, children: space ? getSpaceChildren(room) : [] };
  };
  let found = collectPlaces(spaceId, own);
  let listed = new Map<string, Listed>();
  if (found.some(({ id }) => !joinedRoom(mx, id))) {
    listed = await readListed(mx, spaceId);
    found = collectPlaces(spaceId, (id) => own(id) ?? listed.get(id));
  }

  const read = async ({ id, parent, depth }: typeof found[number]): Promise<Place> => {
    const room = joinedRoom(mx, id);
    if (room) return readPlace(mx, userId, directs, room, { parent, depth });
    const known = listed.get(id);
    return {
      id,
      name: known?.name,
      space: known?.space ?? false,
      parent,
      depth,
      door: known?.door ?? { rule: 'invite' },
      presence: 'unknown',
      mine: false,
      direct: false,
      outranks: false,
      canRemove: false,
      canBlock: false,
    };
  };
  const places = await mapInParallel(found, read);

  // A room here can also be open to the members of a place outside this space, and so on.
  const seen = new Set(places.map(({ id }) => id));
  const doors: Place[] = [];
  let pending = places;
  while (pending.length > 0) {
    const ids = pending
      .flatMap(({ door }) => (door.rule === 'members' ? door.of : []))
      .filter((id) => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    // eslint-disable-next-line no-await-in-loop
    pending = await mapInParallel(ids, (id) => read({ id, parent: undefined, depth: 0 }));
    doors.push(...pending);
  }
  return { places, doors };
};
