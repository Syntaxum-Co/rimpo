import {
  AccountDataEvents,
  ClientEvent,
  Direction,
  EventTimeline,
  MatrixClient,
  MatrixEvent,
  MatrixEventEvent,
  Room,
  RoomEvent,
  SyncState,
} from 'matrix-js-sdk';
import {
  MY_TASKS_EVENT,
  parseMyTasks,
  taskKey,
  TaskRef,
  TaskWish,
  updateMyTasks,
} from './taskIndex';
import { loadCursors, RoomCursor, saveCursors, TaskCursors } from './taskCursors';
import { taskChangeOf, taskOf } from './taskContent';
import { loadTask, taskStateOf } from './taskEvents';

const PAGE = 100;
const PAGES = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const SAVE_MS = 2000;
/** Lets the app draw between batches of messages to decrypt. */
const BATCH = 20;
/** Two devices that see a task differently must not write over each other forever. */
const MAX_WRITES = 3;
const MAX_WAITING = 1000;

const pause = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/**
 * Keeps the person's list of open tasks (`taskIndex.ts`). The server can't search encrypted
 * rooms, so it reads what syncs, and what a room received while this device was away, back to
 * where it had read before. What it can't find is in docs/tasks.md.
 */
export class TaskTracker {
  private readonly cursors: TaskCursors['rooms'];

  private readonly dirty = new Set<string>();

  /** Tasks whose state could not be read; tried again when the connection is back. */
  private readonly retry: TaskCursors['retry'];

  /** What this session found out, written until the account says the same. */
  private readonly wishes = new Map<string, TaskWish & { writes: number }>();

  /** Rooms whose threads were looked at since the app started. */
  private readonly threadsRead = new Set<string>();

  /** Messages without a key so far. */
  private readonly waiting = new Set<string>();

  private readonly listeners = new Set<() => void>();

  private found: TaskRef[] = [];

  private gapRooms: string[] = [];

  private caughtUp = false;

  private running = false;

  private stopped = false;

  private lastWrite: Promise<void> = Promise.resolve();

  private saveTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly mx: MatrixClient) {
    const { rooms, retry } = loadCursors(mx.getSafeUserId());
    this.cursors = rooms;
    this.retry = retry;
  }

  start(): void {
    this.stopped = false;
    this.mx.on(ClientEvent.Sync, this.onSync);
    this.mx.on(RoomEvent.Timeline, this.onTimeline);
    this.mx.on(RoomEvent.LocalEchoUpdated, this.onEcho);
    this.mx.on(RoomEvent.MyMembership, this.onMembership);
    this.mx.on(RoomEvent.Redaction, this.onRedaction);
    this.mx.on(MatrixEventEvent.Decrypted, this.onDecrypted);
    this.mx.on(ClientEvent.AccountData, this.onAccountData);
    this.updateGaps();
    if (this.mx.getSyncState() === SyncState.Syncing) this.catchUp();
  }

  stop(): void {
    this.stopped = true;
    this.mx.off(ClientEvent.Sync, this.onSync);
    this.mx.off(RoomEvent.Timeline, this.onTimeline);
    this.mx.off(RoomEvent.LocalEchoUpdated, this.onEcho);
    this.mx.off(RoomEvent.MyMembership, this.onMembership);
    this.mx.off(RoomEvent.Redaction, this.onRedaction);
    this.mx.off(MatrixEventEvent.Decrypted, this.onDecrypted);
    this.mx.off(ClientEvent.AccountData, this.onAccountData);
    if (this.saveTimer !== undefined) this.saveNow();
  }

  /** Rooms with older messages that were too many to read. The same array until they change. */
  getGaps = (): string[] => this.gapRooms;

  /**
   * Open tasks found in this session, which the account may not list yet. The same array until
   * they change.
   */
  getFound = (): TaskRef[] => this.found;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Reads further back in the rooms of `getGaps`. */
  async readGaps(): Promise<void> {
    // One room at a time: this can be a lot of messages.
    for (let index = 0; index < this.gapRooms.length; index += 1) {
      const room = this.mx.getRoom(this.gapRooms[index]);
      const cursor = room && this.cursors.get(room.roomId);
      if (room && cursor?.gap) {
        // eslint-disable-next-line no-await-in-loop
        const { events, gap } = await this.readBack(room, cursor.gap);
        // eslint-disable-next-line no-await-in-loop
        await this.checkAll(room, events);
        const { id, ts } = this.cursors.get(room.roomId) ?? cursor;
        this.cursors.set(room.roomId, { id, ts, gap });
      }
    }
    this.save();
    this.updateGaps();
  }

  /** Reads where a task stands and puts it on the list, or takes it off. */
  async refresh(room: Room, eventId: string): Promise<void> {
    const ref = { room_id: room.roomId, event_id: eventId };
    const key = taskKey(ref);
    try {
      const loaded = await loadTask(this.mx, room, eventId);
      if (this.retry.delete(key)) this.save();
      // Without the key there is nothing to say about it, so it stays as it is.
      if (loaded.locked) return;
      const state = loaded.event && taskStateOf(room, loaded.event, loaded.changes);
      const listed = !!state && !state.done && state.owner === this.mx.getSafeUserId();
      await this.wish(ref, listed);
    } catch {
      this.retry.set(key, ref);
      this.save();
    }
  }

  /** Lists an open task of the person's without asking the server about it. */
  add(room: Room, eventId: string): void {
    this.wish({ room_id: room.roomId, event_id: eventId }, true);
  }

  private wish(ref: TaskRef, listed: boolean): Promise<void> {
    this.wishes.set(taskKey(ref), { ref, listed, writes: 0 });
    const found = [...this.wishes.values()].filter((each) => each.listed).map((each) => each.ref);
    if (!sameIds(found.map(taskKey), this.found.map(taskKey))) {
      this.found = found;
      this.listeners.forEach((listener) => listener());
    }
    return this.write();
  }

  /** A task seen in its room: an open one of the person's that the list lacks is added. */
  seen(room: Room, eventId: string): void {
    if (!this.isListed(room.roomId, eventId)) this.refresh(room, eventId);
  }

  private onSync = (state: SyncState, _: SyncState | null, data?: { fromCache?: boolean }) => {
    // What the app stored may be older than what this device has read already.
    if (state !== SyncState.Syncing && !(state === SyncState.Prepared && !data?.fromCache)) return;
    this.catchUp();
  };

  private catchUp() {
    if (!this.caughtUp) {
      this.caughtUp = true;
      this.mx.getRooms().forEach((room) => this.dirty.add(room.roomId));
    }
    this.retry.forEach((ref, key) => {
      const room = this.mx.getRoom(ref.room_id);
      if (room?.getMyMembership() === 'join') this.refresh(room, ref.event_id);
      else this.retry.delete(key);
    });
    if (this.wishes.size > 0) this.write();
    this.run();
  }

  private onTimeline = (
    event: MatrixEvent,
    room: Room | undefined,
    toStart: boolean | undefined,
    removed: boolean
  ) => {
    if (!room || removed || event.status !== null) return;
    const inThread = event.threadRootId !== undefined && event.threadRootId !== event.getId();
    // The room's own timeline is read from its end; threads and history aren't part of that.
    if (toStart || inThread) this.check(room, event);
    else this.dirty.add(room.roomId);
  };

  /** What this device sent comes back as an update of its echo, not as a new timeline event. */
  private onEcho = (event: MatrixEvent, room: Room) => {
    this.onTimeline(event, room, false, false);
  };

  private onMembership = (room: Room) => {
    this.dirty.add(room.roomId);
  };

  private onRedaction = (event: MatrixEvent, room: Room) => {
    const deleted = event.getAssociatedId();
    if (deleted && this.isListed(room.roomId, deleted)) this.refresh(room, deleted);
  };

  private onDecrypted = (event: MatrixEvent) => {
    const room = this.mx.getRoom(event.getRoomId());
    if (room && !event.isDecryptionFailure() && this.waiting.delete(event.getId() ?? '')) {
      this.check(room, event);
    }
  };

  private onAccountData = (event: MatrixEvent) => {
    // Another device may have written its own list over a task this one had just added.
    if (event.getType() === MY_TASKS_EVENT && this.wishes.size > 0) this.write();
  };

  private async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const failed: string[] = [];
    while (this.dirty.size > 0 && !this.stopped) {
      const [roomId] = this.dirty;
      this.dirty.delete(roomId);
      const room = this.mx.getRoom(roomId);
      try {
        // eslint-disable-next-line no-await-in-loop
        if (room) await this.readRoom(room);
      } catch {
        failed.push(roomId);
      }
    }
    // The next sync tries again.
    failed.forEach((roomId) => this.dirty.add(roomId));
    this.running = false;
  }

  /** Reads what a room received since the last time. */
  private async readRoom(room: Room): Promise<void> {
    if (room.getMyMembership() !== 'join' || room.isSpaceRoom()) return;
    const cursor = this.cursors.get(room.roomId);
    const fresh: MatrixEvent[] = [];
    let found = false;
    let oldest: EventTimeline = room.getLiveTimeline();
    for (
      let timeline: EventTimeline | null = oldest;
      timeline && !found;
      timeline = timeline.getNeighbouringTimeline(Direction.Backward)
    ) {
      oldest = timeline;
      const events = timeline.getEvents();
      for (let index = events.length - 1; index >= 0 && !found; index -= 1) {
        if (events[index].getId() === cursor?.id) found = true;
        else if (events[index].status === null) fresh.push(events[index]);
      }
    }
    // Before any wait: messages that arrive meanwhile are read next time.
    const [newest] = fresh;

    let gap = cursor?.gap;
    const token = oldest.getPaginationToken(Direction.Backward);
    if (cursor && !found && token) {
      const back = await this.readBack(room, { token, until: cursor.id, ts: cursor.ts });
      fresh.push(...back.events);
      // Reading on from here also passes through an older gap that is still open.
      gap = back.gap ? { ...back.gap, ...(gap && { until: gap.until, ts: gap.ts }) } : gap;
    }
    if (!this.threadsRead.has(room.roomId)) {
      this.threadsRead.add(room.roomId);
      await this.checkThreads(room, cursor?.ts ?? 0);
    }
    await this.checkAll(room, fresh.reverse());

    const next: RoomCursor | undefined = newest
      ? { id: newest.getId() ?? '', ts: newest.getTs(), gap }
      : cursor && { ...cursor, gap };
    if (!next?.id) return;
    this.cursors.set(room.roomId, next);
    this.save();
    this.updateGaps();
  }

  /** Messages before `from.token`, newest first, up to the one that was read before. */
  private async readBack(
    room: Room,
    from: { token: string; until: string; ts: number }
  ): Promise<{ events: MatrixEvent[]; gap?: RoomCursor['gap'] }> {
    const mapper = this.mx.getEventMapper({ decrypt: false });
    const events: MatrixEvent[] = [];
    let { token } = from;
    for (let page = 0; page < PAGES; page += 1) {
      // eslint-disable-next-line no-await-in-loop
      const answer = await this.mx.createMessagesRequest(
        room.roomId,
        token,
        PAGE,
        Direction.Backward
      );
      const at = answer.chunk.findIndex((event) => event.event_id === from.until);
      const chunk = at === -1 ? answer.chunk : answer.chunk.slice(0, at);
      events.push(...chunk.map((event) => mapper(event)));
      // A message the server no longer has can't be met again, so its day ends the search too.
      const past = answer.chunk.some((event) => event.origin_server_ts < from.ts - DAY_MS);
      if (at !== -1 || past || !answer.end) return { events };
      token = answer.end;
    }
    return { events, gap: { ...from, token } };
  }

  /** Replies in threads that the app had stored; new ones come through `onTimeline`. */
  private async checkThreads(room: Room, since: number): Promise<void> {
    const events = room.getThreads().flatMap((thread) => thread.liveTimeline.getEvents());
    await this.checkAll(
      room,
      events.filter((event) => event.status === null && event.getTs() > since)
    );
  }

  private async checkAll(room: Room, events: MatrixEvent[]): Promise<void> {
    for (let start = 0; start < events.length; start += BATCH) {
      const batch = events.slice(start, start + BATCH);
      // eslint-disable-next-line no-await-in-loop
      await Promise.all(batch.map((event) => this.check(room, event)));
      // eslint-disable-next-line no-await-in-loop
      await pause();
    }
  }

  /** Follows up on a message that is a task of the person's, or changes one. */
  private async check(room: Room, event: MatrixEvent): Promise<void> {
    const id = event.getId();
    if (!id || event.isState() || event.isRedacted()) return;
    await this.mx.decryptEventIfNeeded(event);
    if (event.isDecryptionFailure()) {
      if (this.waiting.size < MAX_WAITING) this.waiting.add(id);
      return;
    }
    const me = this.mx.getSafeUserId();
    if (taskOf(event)?.owner === me) {
      await this.refresh(room, id);
      return;
    }
    const found = taskChangeOf(event);
    if (!found) return;
    const { done, owner } = found.change;
    const matters = this.isListed(room.roomId, found.taskId)
      ? done === true || owner !== undefined
      : done === false || owner === me;
    if (matters) await this.refresh(room, found.taskId);
  }

  private listContent = () =>
    this.mx.getAccountData(MY_TASKS_EVENT as keyof AccountDataEvents)?.getContent();

  private isListed(roomId: string, eventId: string): boolean {
    const key = taskKey({ room_id: roomId, event_id: eventId });
    const wish = this.wishes.get(key);
    if (wish) return wish.listed;
    return parseMyTasks(this.listContent()).some((ref) => taskKey(ref) === key);
  }

  /** Each write replaces the whole list, so they go one after another on top of the last. */
  private write(): Promise<void> {
    this.lastWrite = this.lastWrite.then(async () => {
      const wishes = [...this.wishes.values()].filter(({ writes }) => writes < MAX_WRITES);
      const content = updateMyTasks(
        this.listContent(),
        wishes,
        (roomId) => this.mx.getRoom(roomId)?.getMyMembership() === 'join'
      );
      if (!content || this.stopped) return;
      const listed = new Set(parseMyTasks(this.listContent()).map(taskKey));
      try {
        // Resolves once the change came back over sync, so the next write reads it.
        await this.mx.setAccountData(MY_TASKS_EVENT as never, content as never);
        wishes.forEach((wish) => {
          // eslint-disable-next-line no-param-reassign
          if (listed.has(taskKey(wish.ref)) !== wish.listed) wish.writes += 1;
        });
      } catch {
        // Tried again with the next sync.
      }
    });
    return this.lastWrite;
  }

  private save() {
    if (this.saveTimer !== undefined) return;
    this.saveTimer = setTimeout(() => this.saveNow(), SAVE_MS);
  }

  private saveNow() {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    saveCursors(this.mx.getSafeUserId(), { rooms: this.cursors, retry: this.retry });
  }

  private updateGaps() {
    const rooms = [...this.cursors].filter(([, cursor]) => cursor.gap).map(([roomId]) => roomId);
    if (sameIds(rooms, this.gapRooms)) return;
    this.gapRooms = rooms;
    this.listeners.forEach((listener) => listener());
  }
}

const trackers = new WeakMap<MatrixClient, TaskTracker>();

/** The running tracker of a client. */
export const getTaskTracker = (mx: MatrixClient): TaskTracker | undefined => trackers.get(mx);

/** Starts it; the answer stops it. */
export const startTaskTracker = (mx: MatrixClient): (() => void) => {
  const tracker = new TaskTracker(mx);
  trackers.set(mx, tracker);
  tracker.start();
  return () => {
    tracker.stop();
    trackers.delete(mx);
  };
};
