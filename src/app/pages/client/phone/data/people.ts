import { isUserId } from '../../../../utils/matrix';
import { parseMatrixToUser } from '../../../../plugins/matrix-to';

/** Someone the new-message screen can offer: their Matrix ID, the name to show, a picture. */
export type Person = { userId: string; name: string; avatarMxc?: string };

/**
 * Where a suggestion comes from: the full Matrix ID that was typed or pasted, a recent
 * direct-message partner, someone from a room you share, or the server's user directory.
 */
export type PersonSource = 'address' | 'recent' | 'shared' | 'directory';

export type PersonSuggestion = Person & { source: PersonSource };

const decode = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/**
 * The person a typed or pasted text names: a full Matrix ID (`@name:server`) or a `matrix.to`
 * link to a user (encoded or not). Anything else, including partial IDs, is undefined.
 */
export const parseUserAddress = (text: string): string | undefined => {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('@')) return isUserId(trimmed) ? trimmed : undefined;
  if (!/^https?:\/\/matrix\.to\//.test(trimmed)) return undefined;
  const userId = parseMatrixToUser(decode(trimmed));
  return userId && isUserId(userId) ? userId : undefined;
};

const fold = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Whether a person matches what was typed: every word appears in their name or Matrix ID,
 * ignoring case and accents. An empty query matches everyone.
 */
export const matchesPerson = (person: Person, query: string): boolean => {
  const haystack = `${fold(person.name)} ${fold(person.userId)}`;
  return fold(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
};

/**
 * Direct-message partners, each once, in the order of their rooms (pass the rooms newest
 * first). Rooms without a known partner, and yourself, are skipped.
 */
export const recentPartners = (
  roomIds: readonly string[],
  partnerOf: (roomId: string) => string | undefined,
  ownUserId: string
): string[] => {
  const seen = new Set<string>();
  roomIds.forEach((roomId) => {
    const userId = partnerOf(roomId);
    if (userId && userId !== ownUserId) seen.add(userId);
  });
  return [...seen];
};

/**
 * People in the rooms you share, most shared rooms first (ties keep the order they were first
 * seen). Each room's members count once; you are left out.
 */
export const sharedRoomPeople = (
  roomMembers: ReadonlyArray<readonly string[]>,
  ownUserId: string
): string[] => {
  const counts = new Map<string, number>();
  roomMembers.forEach((members) => {
    new Set(members).forEach((userId) => {
      if (userId !== ownUserId) counts.set(userId, (counts.get(userId) ?? 0) + 1);
    });
  });
  // Map keeps insertion order and the sort is stable, so ties stay in first-seen order.
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([userId]) => userId);
};

const SUGGESTIONS = 30;

type SuggestionInput = {
  query: string;
  /** Recent direct-message partners, newest first. */
  recent: readonly Person[];
  /** People from shared rooms, most shared first. */
  shared: readonly Person[];
  /** The user directory's answer for the query (already matched by the server). */
  directory: readonly Person[];
  ownUserId?: string;
  limit?: number;
};

/**
 * The new-message screen's list. A full Matrix ID or `matrix.to` link comes first, so anyone
 * can be messaged even when the directory does not know them. Then recent partners and people
 * from shared rooms that match the query (all of them before typing), then directory results.
 * Each person appears once, at their first place; you never appear.
 */
export const peopleSuggestions = ({
  query,
  recent,
  shared,
  directory,
  ownUserId,
  limit = SUGGESTIONS,
}: SuggestionInput): PersonSuggestion[] => {
  const list: PersonSuggestion[] = [];
  const seen = new Set<string>(ownUserId ? [ownUserId] : []);
  const add = (person: Person, source: PersonSource) => {
    if (seen.has(person.userId)) return;
    seen.add(person.userId);
    list.push({ ...person, source });
  };

  const address = parseUserAddress(query);
  if (address) {
    const known = [...recent, ...shared, ...directory].find((p) => p.userId === address);
    add(known ?? { userId: address, name: address }, 'address');
  }
  // A full address is not a search term for the local lists.
  if (!address) {
    recent.filter((p) => matchesPerson(p, query)).forEach((p) => add(p, 'recent'));
    shared.filter((p) => matchesPerson(p, query)).forEach((p) => add(p, 'shared'));
  }
  directory.forEach((p) => add(p, 'directory'));
  return list.slice(0, limit);
};

/**
 * The direct-message room you already have with a person, from `m.direct`: the most recently
 * active one you are joined to. Damaged account data reads as none.
 */
export const findDirectRoom = (
  direct: Record<string, unknown> | undefined,
  userId: string,
  isJoined: (roomId: string) => boolean,
  lastActive: (roomId: string) => number
): string | undefined => {
  const rooms = direct?.[userId];
  if (!Array.isArray(rooms)) return undefined;
  return rooms
    .filter((id): id is string => typeof id === 'string' && isJoined(id))
    .sort((a, b) => lastActive(b) - lastActive(a))[0];
};

/**
 * Whether a new direct chat is end-to-end encrypted. A chat with an agent never is: the
 * Gateway does not read encrypted rooms. Anyone else gets what the switch says.
 */
export const directChatEncrypted = (
  userId: string,
  agentIds: readonly string[],
  encryption: boolean
): boolean => !agentIds.includes(userId) && encryption;
