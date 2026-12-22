/** Rows in the start page's lists: enough to act on, short enough to fit a window. */
export const NEEDS_YOU_ROWS = 5;
export const CONTINUE_ROWS = 8;

/**
 * The start page's lists from the rooms, newest activity first: the ones with a mention of you,
 * then everything else to continue. No room is in both.
 */
export const startRooms = (
  roomIds: readonly string[],
  mentionsYou: (roomId: string) => boolean
): { needsYou: string[]; more: boolean; recent: string[] } => {
  const needsYou = roomIds.filter(mentionsYou);
  return {
    needsYou: needsYou.slice(0, NEEDS_YOU_ROWS),
    more: needsYou.length > NEEDS_YOU_ROWS,
    recent: roomIds.filter((id) => !mentionsYou(id)).slice(0, CONTINUE_ROWS),
  };
};
