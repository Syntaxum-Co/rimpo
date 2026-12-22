/** The spaces a room or space is listed in, by its ID (`roomToParentsAtom`). */
export type Parents = ReadonlyMap<string, ReadonlySet<string>>;

export type SpaceNode = { id: string; depth: number };

/** Ids by the space they are listed in. */
export const childrenBySpace = (parents: Parents): Map<string, string[]> => {
  const children = new Map<string, string[]>();
  parents.forEach((spaces, id) => {
    spaces.forEach((spaceId) => {
      const list = children.get(spaceId);
      if (list) list.push(id);
      else children.set(spaceId, [id]);
    });
  });
  return children;
};

/**
 * A space followed by the spaces nested in it, each right after its parent. A space listed twice,
 * or one that contains itself further down, appears once, at its first place.
 */
export const spaceTree = (
  rootId: string,
  subspacesOf: (spaceId: string) => readonly string[]
): SpaceNode[] => {
  const seen = new Set<string>();
  const visit = (id: string, depth: number): SpaceNode[] => {
    if (seen.has(id)) return [];
    seen.add(id);
    return [{ id, depth }, ...subspacesOf(id).flatMap((child) => visit(child, depth + 1))];
  };
  return visit(rootId, 0);
};
