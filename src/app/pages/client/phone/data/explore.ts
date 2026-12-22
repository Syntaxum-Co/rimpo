/*
 * Pure choices behind Explore: what a public directory row shows, which servers the picker
 * lists and what counts as a server name.
 */

/** A room as `/publicRooms` returns it (the parts Explore reads). */
export type DirectoryRoom = {
  room_id: string;
  name?: string;
  canonical_alias?: string;
  topic?: string;
  avatar_url?: string;
  num_joined_members: number;
  room_type?: string;
};

export type DirectoryRow = {
  roomId: string;
  /** What to open or join it by: its address, or its ID when it has none. */
  address: string;
  /** Undefined when it has neither name nor address; the row then says "Unnamed". */
  name?: string;
  topic?: string;
  avatarMxc?: string;
  members: number;
  space: boolean;
  joined: boolean;
};

/** The directory's rows in the server's order; a room repeated between pages shows once. */
export const directoryRows = (
  rooms: readonly DirectoryRoom[],
  isJoined: (roomId: string) => boolean
): DirectoryRow[] => {
  const seen = new Set<string>();
  return rooms.flatMap((room) => {
    if (seen.has(room.room_id)) return [];
    seen.add(room.room_id);
    return [
      {
        roomId: room.room_id,
        address: room.canonical_alias || room.room_id,
        name: room.name || room.canonical_alias || undefined,
        topic: room.topic?.trim() || undefined,
        avatarMxc: room.avatar_url || undefined,
        members: room.num_joined_members,
        space: room.room_type === 'm.space',
        joined: isJoined(room.room_id),
      },
    ];
  });
};

export type DirectoryFilter = 'all' | 'rooms' | 'spaces';

/** The filter chips, in order, with their translation keys. */
export const DIRECTORY_FILTERS: ReadonlyArray<{ key: DirectoryFilter; label: string }> = [
  { key: 'all', label: 'Pages.explore.filter_all' },
  { key: 'rooms', label: 'Pages.explore.filter_rooms' },
  { key: 'spaces', label: 'Pages.explore.filter_spaces' },
];

/** The request's `room_types`: `null` is a plain room, and nothing asks for every type. */
export const directoryRoomTypes = (filter: DirectoryFilter): Array<string | null> | undefined => {
  if (filter === 'rooms') return [null];
  if (filter === 'spaces') return ['m.space'];
  return undefined;
};

/** The servers to pick from: your own, the configured ones, then the one that is open. */
export const exploreServers = (
  own: string | undefined,
  configured: readonly string[] | undefined,
  current: string | undefined
): string[] =>
  Array.from(
    new Set([own, ...(configured ?? []), current].filter((name): name is string => !!name))
  );

const SERVER_NAME = /^(?:\[[0-9a-f:.]+\]|[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::\d{1,5})?$/;

/** A typed server name, or undefined if it is not one. Accepts a pasted `https://` address. */
export const parseServerName = (input: string): string | undefined => {
  const name = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '');
  return SERVER_NAME.test(name) ? name : undefined;
};
