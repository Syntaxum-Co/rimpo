import { taskKey, TaskRef } from './taskIndex';

/**
 * How far this device has looked for tasks in each room, so that what arrived while it was away
 * is read, however much that was. IDs and pagination tokens only, on this device only.
 */
export type Gap = { token: string; until: string; ts: number };
export type RoomCursor = {
  id: string;
  ts: number;
  /** Older messages that were too many to read at once. */
  gap?: Gap;
};
export type TaskCursors = {
  rooms: Map<string, RoomCursor>;
  /** Tasks that were found but whose state could not be read yet. */
  retry: Map<string, TaskRef>;
};

const KEY = 'rimpo.taskCursors';

export const loadCursors = (userId: string): TaskCursors => {
  const none = () => ({ rooms: new Map(), retry: new Map() });
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (stored?.user !== userId || !Array.isArray(stored.rooms)) return none();
    const retry: TaskRef[] = stored.retry ?? [];
    return {
      rooms: new Map(stored.rooms),
      retry: new Map(retry.map((ref) => [taskKey(ref), ref])),
    };
  } catch {
    return none();
  }
};

export const saveCursors = (userId: string, { rooms, retry }: TaskCursors): void => {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ user: userId, rooms: [...rooms], retry: [...retry.values()] })
    );
  } catch {
    // Without storage, the next start looks at what is loaded again.
  }
};
