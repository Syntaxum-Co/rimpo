import { MatrixError } from 'matrix-js-sdk';
import { CreateRoomAccess } from '../../../../components/create-room/types';

/*
 * Pure choices behind the native create, join, lobby and room settings screens. The Matrix
 * calls stay Cinny's; these decide what the phone offers and sends.
 */

/** "Who can join" when creating: invited people, members of the parent space, or anyone. */
export const createAccessChoices = (inSpace: boolean): CreateRoomAccess[] =>
  inSpace
    ? [CreateRoomAccess.Private, CreateRoomAccess.Restricted, CreateRoomAccess.Public]
    : [CreateRoomAccess.Private, CreateRoomAccess.Public];

export type CreateForm = {
  name: string;
  topic: string;
  access: CreateRoomAccess;
  /** Only private and space-only rooms can be encrypted (Cinny's rule). */
  encryption: boolean;
  /** The public address's local part; only public rooms get one. */
  address: string;
};

export type CreateRequest = {
  name: string;
  topic?: string;
  access: CreateRoomAccess;
  encryption: boolean;
  aliasLocalPart?: string;
};

/** The create request a phone form sends, or undefined while the name is empty. */
export const createRequest = (form: CreateForm): CreateRequest | undefined => {
  const name = form.name.trim();
  if (!name) return undefined;
  const publicRoom = form.access === CreateRoomAccess.Public;
  const address = form.address.trim().replace(/ /g, '-');
  return {
    name,
    topic: form.topic.trim() || undefined,
    access: form.access,
    encryption: !publicRoom && form.encryption,
    aliasLocalPart: publicRoom && address ? address : undefined,
  };
};

export type JoinRuleChoice = 'invite' | 'knock' | 'restricted' | 'public';

/** The join rules a room's version and place allow, as Cinny's room settings offer them. */
export const joinRuleChoices = ({
  knock,
  restricted,
  inSpace,
}: {
  knock: boolean;
  restricted: boolean;
  inSpace: boolean;
}): JoinRuleChoice[] => {
  const choices: JoinRuleChoice[] = ['invite'];
  if (knock) choices.push('knock');
  if (restricted && inSpace) choices.push('restricted');
  choices.push('public');
  return choices;
};

export type FailureKey =
  | 'Phone.errors.forbidden'
  | 'Phone.errors.not_found'
  | 'Phone.errors.rate'
  | 'Phone.errors.network'
  | 'Phone.errors.in_use'
  | 'Phone.errors.generic';

/** A plain-language reason for a failed Matrix call (create, join, invite, moderate, save). */
export const failureKey = (error: unknown): FailureKey => {
  if (error instanceof MatrixError) {
    if (error.errcode === 'M_LIMIT_EXCEEDED' || error.httpStatus === 429)
      return 'Phone.errors.rate';
    if (error.errcode === 'M_FORBIDDEN' || error.httpStatus === 403)
      return 'Phone.errors.forbidden';
    if (error.errcode === 'M_NOT_FOUND' || error.httpStatus === 404)
      return 'Phone.errors.not_found';
    if (error.errcode === 'M_ROOM_IN_USE') return 'Phone.errors.in_use';
    return 'Phone.errors.generic';
  }
  if (error instanceof TypeError || (error instanceof Error && error.name === 'ConnectionError')) {
    return 'Phone.errors.network';
  }
  return 'Phone.errors.generic';
};

/** A child of a space as the server's hierarchy describes it. */
export type HierarchyChild = {
  room_id: string;
  name?: string;
  canonical_alias?: string;
  topic?: string;
  num_joined_members: number;
  room_type?: string;
};

export type LobbyRow = {
  roomId: string;
  name: string;
  topic?: string;
  members: number;
  space: boolean;
  joined: boolean;
};

/**
 * A space's lobby: its subspaces, then its rooms, each by name. The space itself (the first
 * entry the hierarchy returns) is not a row.
 */
export const lobbyRows = (
  spaceId: string,
  children: Iterable<HierarchyChild>,
  isJoined: (roomId: string) => boolean
): LobbyRow[] => {
  const rows = Array.from(children)
    .filter((child) => child.room_id !== spaceId)
    .map((child) => ({
      roomId: child.room_id,
      name: child.name || child.canonical_alias || child.room_id,
      topic: child.topic || undefined,
      members: child.num_joined_members,
      space: child.room_type === 'm.space',
      joined: isJoined(child.room_id),
    }));
  const byName = (a: LobbyRow, b: LobbyRow) => a.name.localeCompare(b.name);
  return [
    ...rows.filter((row) => row.space).sort(byName),
    ...rows.filter((row) => !row.space).sort(byName),
  ];
};

const SUGGESTIONS = 5;

/**
 * People to invite as the field is typed: the account's direct-chat partners whose ID holds
 * the text, minus the room's members. Nothing until something is typed, and nothing once the
 * field holds an exact ID that is the only match.
 */
export const inviteSuggestions = (
  people: readonly string[],
  typed: string,
  isMember: (userId: string) => boolean
): string[] => {
  const query = typed.trim().replace(/^@/, '').toLowerCase();
  if (!query) return [];
  const matches = people.filter(
    (userId) => !isMember(userId) && userId.slice(1).toLowerCase().includes(query)
  );
  if (matches.length === 1 && matches[0] === typed.trim()) return [];
  return matches.slice(0, SUGGESTIONS);
};
