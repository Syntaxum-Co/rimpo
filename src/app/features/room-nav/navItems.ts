export type NavFilter = 'all' | 'unread';

/** The section favorite rooms move to, above every other one. */
export const FAVORITES_SECTION = 'favorites';

/** A titled group of rooms: a space, the rooms in no space, the direct messages. */
export type NavSection = { id: string; roomIds: readonly string[] };

export type NavListItem =
  | { kind: 'section'; sectionId: string }
  | { kind: 'room'; sectionId: string; roomId: string };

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
 * Favorites leave their section for "Favorites", which comes first and lists each of them once.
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

  const add = (sectionId: string, roomIds: readonly string[], showEmpty: boolean) => {
    const unreadOnly = filter === 'unread' || isClosed(sectionId);
    const shown = unreadOnly ? roomIds.filter((id) => isUnread(id) || isKept(id)) : roomIds;
    // A closed section keeps its title, which opens it again.
    const hasTitle = shown.length > 0 || (filter === 'all' && (roomIds.length > 0 || showEmpty));
    if (!hasTitle) return;
    items.push({ kind: 'section', sectionId });
    shown.forEach((roomId) => items.push({ kind: 'room', sectionId, roomId }));
  };

  add(FAVORITES_SECTION, favorites, false);
  sections.forEach(({ id, roomIds }) => {
    const own = roomIds.filter((roomId) => !isFavorite(roomId) && !(unique && listed.has(roomId)));
    own.forEach((roomId) => listed.add(roomId));
    add(id, own, !!emptySections);
  });
  return items;
};
