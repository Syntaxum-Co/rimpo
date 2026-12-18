/**
 * The Direct tab's rooms: every joined direct-message room (`m.direct`), whatever space Rooms
 * shows, newest activity first.
 */
export const directRoomIds = (
  joinedRooms: readonly string[],
  directs: ReadonlySet<string>,
  lastActive: (roomId: string) => number
): string[] =>
  joinedRooms.filter((id) => directs.has(id)).sort((a, b) => lastActive(b) - lastActive(a));
