export type NavFilter = 'all' | 'unread';

/** The section favorite rooms move to, above every other one. */
export const FAVORITES_SECTION = 'favorites';

/** A titled group of rooms: a space, the rooms in no space, the direct messages. */
export type NavSection = {
  id: string;
  roomIds: readonly string[];
  /** How deep a nested space sits; its sections follow their parent's. */
  depth?: number;
};

export type NavListItem =
  | { kind: 'section'; sectionId: string; depth: number }
  | { kind: 'room'; sectionId: string; roomId: string; depth: number };

type NavItemsInput = {
  sections: readonly NavSection[];
  filter: NavFilter;
  isUnread: (roomId: string) => boolean;
  isFavorite: (roomId: string) => boolean;
  /** A closed section still lists its unread rooms. */
  isClosed: (sectionId: string) => boolean;
  /** Rooms that stay listed whatever hides the others: the open room, the one in a call. */
  isKept: (roomId: string) => boolean;
  /** List a room once, in its first section, instead of in every section that has it. */
  unique?: boolean;
  /** Keep the title of a section without rooms, except when only unread rooms are listed. */
  emptySections?: boolean;
};

/**
 * The rows of a sidebar room list: each section's title followed by the rooms it shows.
 * Closing a section closes the ones nested in it, and one that only has nested sections with
 * rooms keeps its title. Favorites leave their section for "Favorites", which comes first and lists each of them once.
 */
export const navItems = ({
  sections,
  filter,
  isUnread,
  isFavorite,
  isClosed,
  isKept,
  unique,
  emptySections,
}: NavItemsInput): NavListItem[] => {
  const favorites = [...new Set(sections.flatMap(({ roomIds }) => roomIds))].filter(isFavorite);
  const listed = new Set<string>();
  const items: NavListItem[] = [];

  const filtered = (roomIds: readonly string[]) =>
    roomIds.filter((id) => isUnread(id) || isKept(id));
  const push = (sectionId: string, roomIds: readonly string[], depth: number) => {
    items.push({ kind: 'section', sectionId, depth });
    roomIds.forEach((roomId) => items.push({ kind: 'room', sectionId, roomId, depth }));
  };

  if (favorites.length > 0) {
    const shown =
      filter === 'unread' || isClosed(FAVORITES_SECTION) ? filtered(favorites) : favorites;
    if (shown.length > 0 || filter === 'all') push(FAVORITES_SECTION, shown, 0);
  }

  const own = sections.map(({ roomIds }) => {
    const rooms = roomIds.filter((id) => !isFavorite(id) && !(unique && listed.has(id)));
    rooms.forEach((id) => listed.add(id));
    return rooms;
  });
  // The depth of the closed section we are inside of, if any.
  let closedDepth: number | undefined;
  sections.forEach(({ id, depth = 0 }, index) => {
    if (closedDepth !== undefined && depth <= closedDepth) closedDepth = undefined;
    const hidden = closedDepth !== undefined;
    const closed = isClosed(id);
    if (closed && !hidden) closedDepth = depth;

    const shown = filter === 'unread' || closed || hidden ? filtered(own[index]) : own[index];
    let nestedRooms = false;
    for (let i = index + 1; i < sections.length && (sections[i].depth ?? 0) > depth; i += 1) {
      nestedRooms = nestedRooms || own[i].length > 0;
    }
    // A closed section keeps its title, which opens it again.
    const hasTitle =
      shown.length > 0 ||
      (filter === 'all' && !hidden && (own[index].length > 0 || nestedRooms || !!emptySections));
    if (hasTitle) push(id, shown, depth);
  });
  return items;
};
