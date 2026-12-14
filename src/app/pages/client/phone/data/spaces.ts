export type SpaceEntry =
  | { kind: 'space'; spaceId: string }
  | { kind: 'direct' }
  | { kind: 'other' };

export type SpaceGraph = {
  topLevelSpaces: string[];
  children: ReadonlyMap<string, readonly string[]>;
  isSpace: (roomId: string) => boolean;
};

export const roomsInSpace = (spaceId: string, graph: SpaceGraph): Set<string> => {
  const rooms = new Set<string>();
  const visited = new Set<string>([spaceId]);
  const stack = [spaceId];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    (graph.children.get(current) ?? []).forEach((child) => {
      if (graph.isSpace(child)) {
        if (!visited.has(child)) {
          visited.add(child);
          stack.push(child);
        }
      } else {
        rooms.add(child);
      }
    });
  }
  return rooms;
};

const roomsInAnySpace = (graph: SpaceGraph): Set<string> => {
  const all = new Set<string>();
  graph.topLevelSpaces.forEach((id) => roomsInSpace(id, graph).forEach((r) => all.add(r)));
  return all;
};

const orphanRooms = (graph: SpaceGraph, rooms: readonly string[], directs: ReadonlySet<string>) => {
  const inSpace = roomsInAnySpace(graph);
  return rooms.filter((r) => !directs.has(r) && !inSpace.has(r) && !graph.isSpace(r));
};

export const listEntries = (
  graph: SpaceGraph,
  rooms: readonly string[],
  directs: ReadonlySet<string>
): SpaceEntry[] => {
  const entries: SpaceEntry[] = graph.topLevelSpaces.map((spaceId) => ({
    kind: 'space',
    spaceId,
  }));
  entries.push({ kind: 'direct' });
  if (orphanRooms(graph, rooms, directs).length > 0) entries.push({ kind: 'other' });
  return entries;
};

export const roomsForEntry = (
  entry: SpaceEntry,
  graph: SpaceGraph,
  rooms: readonly string[],
  directs: ReadonlySet<string>
): string[] => {
  if (entry.kind === 'direct') return rooms.filter((r) => directs.has(r));
  if (entry.kind === 'other') return orphanRooms(graph, rooms, directs);
  const inSpace = roomsInSpace(entry.spaceId, graph);
  return rooms.filter((r) => inSpace.has(r) && !directs.has(r));
};

export const entryKey = (entry: SpaceEntry): string =>
  entry.kind === 'space' ? `space:${entry.spaceId}` : entry.kind;

export const resolveEntry = (
  saved: SpaceEntry | undefined,
  entries: SpaceEntry[],
  activity: (spaceId: string) => number
): SpaceEntry => {
  if (saved) {
    const key = entryKey(saved);
    const found = entries.find((e) => entryKey(e) === key);
    if (found) return found;
  }
  let best: SpaceEntry | undefined;
  let bestScore = -Infinity;
  entries.forEach((e) => {
    if (e.kind !== 'space') return;
    const score = activity(e.spaceId);
    if (score > bestScore) {
      best = e;
      bestScore = score;
    }
  });
  if (best) return best;
  // Without spaces, Chats shows the other rooms: direct messages have a tab of their own.
  return entries.find((e) => e.kind === 'other') ?? { kind: 'direct' };
};
