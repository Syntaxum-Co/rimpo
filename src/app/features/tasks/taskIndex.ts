/**
 * Which open tasks are the person's own: private account data, so every device has the same list
 * and finds tasks that its own timelines no longer hold. Account data isn't encrypted, so it
 * holds IDs only; the task itself is read from its room.
 */
export const MY_TASKS_EVENT = 'com.rimpo.my_tasks';
const VERSION = 1;
/** Account data is one event, and servers limit its size; this stays below it. */
export const MAX_MY_TASKS = 300;
const MAX_ID_LENGTH = 255;

export type TaskRef = { room_id: string; event_id: string };
/** Newest first. */
export type MyTasksContent = { version: number; items: TaskRef[] };

const isId = (value: unknown, sigil: string): value is string =>
  typeof value === 'string' && value.startsWith(sigil) && value.length <= MAX_ID_LENGTH;

export const taskKey = ({ room_id: roomId, event_id: eventId }: TaskRef) => `${roomId} ${eventId}`;

export const parseMyTasks = (content: unknown): TaskRef[] => {
  const { version, items } = (content ?? {}) as Partial<MyTasksContent>;
  if (version !== VERSION || !Array.isArray(items)) return [];
  const refs = new Map<string, TaskRef>();
  items.forEach((item) => {
    if (refs.size >= MAX_MY_TASKS) return;
    if (!isId(item?.room_id, '!') || !isId(item?.event_id, '$')) return;
    const ref = { room_id: item.room_id, event_id: item.event_id };
    refs.set(taskKey(ref), ref);
  });
  return [...refs.values()];
};

export type TaskWish = { ref: TaskRef; listed: boolean };

/**
 * The list with tasks added and removed, or `undefined` when it says all that already. A full
 * list first lets go of rooms the person left; after that, new tasks don't fit.
 */
export const updateMyTasks = (
  content: unknown,
  wishes: TaskWish[],
  isJoined: (roomId: string) => boolean
): MyTasksContent | undefined => {
  const version = (content as Partial<MyTasksContent> | undefined)?.version;
  // Written by a newer app: saving this one's format would lose it.
  if (typeof version === 'number' && version > VERSION) return undefined;
  const before = parseMyTasks(content);
  const removed = new Set(wishes.filter(({ listed }) => !listed).map(({ ref }) => taskKey(ref)));
  const known = new Set(before.map(taskKey));
  const added = wishes
    .filter(({ ref, listed }) => listed && !known.has(taskKey(ref)))
    .map(({ ref }) => ({ room_id: ref.room_id, event_id: ref.event_id }));
  let kept = before.filter((ref) => !removed.has(taskKey(ref)));
  if (kept.length + added.length > MAX_MY_TASKS) {
    kept = kept.filter((ref) => isJoined(ref.room_id));
  }
  const room = Math.max(0, MAX_MY_TASKS - kept.length);
  const items = [...added.slice(0, room), ...kept];
  if (items.length === before.length && items.every((ref) => known.has(taskKey(ref)))) {
    return undefined;
  }
  return { version: VERSION, items };
};
