/** Rows in each list of the start page: enough to act on, short enough to fit a window. */
export const START_ROWS = 6;

/**
 * The start page's two lists from the rooms, newest activity first: the unread ones (and how
 * many more there are), then the latest others. No room is in both.
 */
export const startRooms = (
  roomIds: readonly string[],
  isUnread: (roomId: string) => boolean,
  rows = START_ROWS
): { unread: string[]; moreUnread: number; recent: string[] } => {
  const unread = roomIds.filter(isUnread);
  return {
    unread: unread.slice(0, rows),
    moreUnread: Math.max(0, unread.length - rows),
    recent: roomIds.filter((id) => !isUnread(id)).slice(0, rows),
  };
};
