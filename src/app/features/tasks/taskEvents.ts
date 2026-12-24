import {
  Direction,
  EventStatus,
  EventType,
  MatrixClient,
  MatrixError,
  MatrixEvent,
  RelationType,
  Room,
} from 'matrix-js-sdk';
import { taskChangeOf, taskOf } from './taskContent';
import { settleTask, TaskChangeRecord, TaskState } from './taskState';

const PAGE = 100;
/** Newest first, so a task with more changes than this still ends up where it stands now. */
const MAX_CHANGE_PAGES = 5;

export type LoadedTask = {
  /** The task's own message; none when it was deleted or was never a task. */
  event?: MatrixEvent;
  changes: MatrixEvent[];
  /** This device has no key for the message. */
  locked?: boolean;
};

const fetchTaskEvent = async (
  mx: MatrixClient,
  room: Room,
  eventId: string
): Promise<MatrixEvent | undefined> => {
  const known = room.findEventById(eventId);
  if (known) return known;
  try {
    return mx.getEventMapper()(await mx.fetchRoomEvent(room.roomId, eventId));
  } catch (error) {
    const code = error instanceof MatrixError ? error.errcode : undefined;
    if (code === 'M_NOT_FOUND' || code === 'M_FORBIDDEN') return undefined;
    throw error;
  }
};

/**
 * A task and everything that changed it, asked from the server: a timeline may hold only a part.
 * Throws when the server can't be reached.
 */
export const loadTask = async (
  mx: MatrixClient,
  room: Room,
  eventId: string
): Promise<LoadedTask> => {
  const event = await fetchTaskEvent(mx, room, eventId);
  if (!event) return { changes: [] };
  await mx.decryptEventIfNeeded(event);
  if (event.isDecryptionFailure()) return { event, changes: [], locked: true };
  if (!taskOf(event)) return { changes: [] };

  const mapper = mx.getEventMapper();
  const changes: MatrixEvent[] = [];
  let from: string | undefined;
  for (let page = 0; page < MAX_CHANGE_PAGES; page += 1) {
    // One page names the next.
    // eslint-disable-next-line no-await-in-loop
    const answer = await mx.fetchRelations(room.roomId, eventId, RelationType.Reference, null, {
      dir: Direction.Backward,
      limit: PAGE,
      from,
    });
    changes.push(...answer.chunk.map(mapper));
    from = answer.next_batch;
    if (!from) break;
  }
  await Promise.all(changes.map((change) => mx.decryptEventIfNeeded(change)));
  return { event, changes };
};

/** The changes that arrived in the room's timelines, those being sent included. */
const changesInRoom = (room: Room, taskId: string): MatrixEvent[] =>
  room.relations
    .getChildEventsForEvent(taskId, RelationType.Reference, EventType.RoomMessage)
    ?.getRelations() ?? [];

const FAILED: (EventStatus | null)[] = [EventStatus.NOT_SENT, EventStatus.CANCELLED];

/** The last instant a `Date` can hold. */
const LAST_TIME = 8.64e15;

const toRecord = (event: MatrixEvent, taskId: string): TaskChangeRecord | undefined => {
  const found = taskChangeOf(event);
  const id = event.getId();
  const sender = event.getSender();
  if (!found || found.taskId !== taskId || !id || !sender || FAILED.includes(event.status)) {
    return undefined;
  }
  // Until sync brings it, a change of this device comes after the ones that have the server's
  // time, whatever its clock says, and several of them in the order they were made.
  const ts = event.status === null ? event.getTs() : LAST_TIME + event.getTs();
  return { id, sender, ts, change: found.change };
};

/** Where a task stands, from what the server gave and what arrived since. */
export const taskStateOf = (
  room: Room,
  event: MatrixEvent,
  loaded: MatrixEvent[] = []
): TaskState | undefined => {
  const task = taskOf(event);
  const id = event.getId();
  const creator = event.getSender();
  if (!task || !id || !creator) return undefined;
  const records = new Map<string, TaskChangeRecord>();
  [...loaded, ...changesInRoom(room, id)].forEach((change) => {
    const record = toRecord(change, id);
    if (record) records.set(record.id, record);
  });
  return settleTask(task, creator, [...records.values()]);
};
