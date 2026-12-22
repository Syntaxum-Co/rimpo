import { HistoryVisibility, JoinRule } from 'matrix-js-sdk';

export type RoomAccess = {
  encrypted: boolean;
  joinRule: string;
  history: string;
};

/** Who can read what is written in a room, from widest to narrowest. */
export type RoomReaders = 'anyone' | 'anyone_joins' | 'space_joins' | 'servers' | 'people';

/**
 * Who can read a room's messages. Without encryption the members' servers can always read them,
 * so that is said unless a wider group already can.
 */
export const getRoomReaders = ({ encrypted, joinRule, history }: RoomAccess): RoomReaders => {
  // Strangers only get ciphertext out of an encrypted room.
  if (history === HistoryVisibility.WorldReadable && !encrypted) return 'anyone';
  if (joinRule === JoinRule.Public) return 'anyone_joins';
  if (joinRule === JoinRule.Restricted || joinRule === 'knock_restricted') return 'space_joins';
  return encrypted ? 'people' : 'servers';
};

/** The servers that hold a copy of the room, the ones with most members first. */
export const getMemberServers = (userIds: string[]): string[] => {
  const counts = new Map<string, number>();
  userIds.forEach((userId) => {
    const server = userId.slice(userId.indexOf(':') + 1);
    if (server && server !== userId) counts.set(server, (counts.get(server) ?? 0) + 1);
  });
  return Array.from(counts)
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([server]) => server);
};
