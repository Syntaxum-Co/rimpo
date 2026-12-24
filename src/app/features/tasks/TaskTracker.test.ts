import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ClientEvent,
  IRoomEvent,
  MatrixClient,
  MatrixEvent,
  Room,
  RoomEvent,
  SyncState,
} from 'matrix-js-sdk';
import { MY_TASKS_EVENT, parseMyTasks } from './taskIndex';
import { TASK_CHANGE_KEY, TASK_KEY } from './taskContent';
import { TaskTracker } from './TaskTracker';

const ME = '@me:example.org';
const BOB = '@bob:example.org';
const ROOM = '!r:example.org';
const PAGE = 100;

const raw = (id: number, content: object = {}, sender = BOB): IRoomEvent =>
  ({
    type: 'm.room.message',
    event_id: `$${id}`,
    room_id: ROOM,
    sender,
    origin_server_ts: 1_700_000_000_000 + id,
    content: { msgtype: 'm.text', body: 'x', ...content },
  } as IRoomEvent);
const task = (id: number, owner = ME) =>
  raw(id, { [TASK_KEY]: { version: 1, title: `Task ${id}`, owner } });
const change = (id: number, taskId: number, data: object, sender = BOB) =>
  raw(
    id,
    {
      [TASK_CHANGE_KEY]: { version: 1, ...data },
      'm.relates_to': { rel_type: 'm.reference', event_id: `$${taskId}` },
    },
    sender
  );

/** A homeserver with one room, and a device that holds the last `loaded` of its messages. */
const makeWorld = (history: IRoomEvent[]) => {
  const account: { content?: unknown } = {};
  let loaded = history.length;
  let membership = 'join';
  let offline = false;
  const pages: string[] = [];
  const handlers = new Map<string, Set<(...args: unknown[]) => void>>();
  const emit = (name: string, ...args: unknown[]) =>
    handlers.get(name)?.forEach((handler) => handler(...args));
  const timeline = {
    getEvents: () => history.slice(history.length - loaded).map((event) => new MatrixEvent(event)),
    getNeighbouringTimeline: () => null,
    getPaginationToken: () => (loaded < history.length ? `${history.length - loaded}` : null),
  };
  const room = {
    roomId: ROOM,
    getMyMembership: () => membership,
    isSpaceRoom: () => false,
    getLiveTimeline: () => timeline,
    getThreads: () => [],
    findEventById: () => undefined,
    relations: { getChildEventsForEvent: () => undefined },
  } as unknown as Room;
  const ask = <T>(answer: T): Promise<T> =>
    offline ? Promise.reject(new Error('offline')) : Promise.resolve(answer);
  const mx = {
    getSafeUserId: () => ME,
    getRooms: () => [room],
    getRoom: (id: string) => (id === ROOM ? room : null),
    getSyncState: () => null,
    on: (name: string, handler: () => void) =>
      handlers.set(name, (handlers.get(name) ?? new Set()).add(handler)),
    off: (name: string, handler: () => void) => handlers.get(name)?.delete(handler),
    getAccountData: () => (account.content ? { getContent: () => account.content } : undefined),
    setAccountData: (type: string, content: unknown) => {
      account.content = content;
      emit(ClientEvent.AccountData, { getType: () => type });
      return Promise.resolve({});
    },
    decryptEventIfNeeded: () => Promise.resolve(),
    getEventMapper: () => (event: IRoomEvent) => new MatrixEvent(event),
    fetchRoomEvent: (_: string, id: string) =>
      ask(history.find((event) => event.event_id === id) as IRoomEvent),
    fetchRelations: (_: string, id: string) =>
      ask({
        chunk: history.filter(
          (event) => (event.content['m.relates_to'] as { event_id?: string })?.event_id === id
        ),
      }),
    createMessagesRequest: (_: string, token: string) => {
      pages.push(token);
      const end = Number(token);
      const start = Math.max(0, end - PAGE);
      return ask({
        chunk: history.slice(start, end).reverse(),
        end: start > 0 ? `${start}` : undefined,
      });
    },
  } as unknown as MatrixClient;
  return {
    mx,
    room,
    pages,
    listed: () => parseMyTasks(account.content).map(({ event_id: id }) => id),
    receive: (events: IRoomEvent[], keep = history.length + events.length) => {
      history.push(...events);
      loaded = keep;
    },
    setOffline: (value: boolean) => {
      offline = value;
    },
    /** What this device sent comes back: the SDK updates its echo, without a timeline event. */
    echo: (event: IRoomEvent) => {
      history.push(event);
      loaded = history.length;
      emit(RoomEvent.LocalEchoUpdated, new MatrixEvent(event), room, '~old', 'sent');
    },
    leave: () => {
      membership = 'leave';
    },
    sync: async () => {
      emit(ClientEvent.Sync, SyncState.Syncing, null, {});
      // Longer than it takes to read the most messages of any test here.
      await new Promise((resolve) => {
        setTimeout(resolve, 400);
      });
    },
  };
};
type World = ReturnType<typeof makeWorld>;

/** Runs the app once: start, one sync, stop. */
const session = async ({ mx, sync }: World): Promise<TaskTracker> => {
  const tracker = new TaskTracker(mx);
  tracker.start();
  await sync();
  tracker.stop();
  return tracker;
};
const chatter = (from: number, count: number) =>
  Array.from({ length: count }, (_, index) => raw(from + index));

describe('TaskTracker', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lists my open tasks, and not those of others or those that are done', async () => {
    const world = makeWorld([
      task(1),
      task(2, BOB),
      task(3),
      change(4, 3, { done: true }),
      task(5, BOB),
      change(6, 5, { owner: ME }),
    ]);
    await session(world);
    expect(world.listed().sort()).toEqual(['$1', '$5']);
  });

  it('takes a task off when it is done or given away, and back when reopened', async () => {
    const world = makeWorld([task(1), task(2)]);
    await session(world);
    world.receive([change(3, 1, { done: true }), change(4, 2, { owner: BOB })]);
    await session(world);
    expect(world.listed()).toEqual([]);
    world.receive([change(5, 1, { done: false })]);
    await session(world);
    expect(world.listed()).toEqual(['$1']);
  });

  it('is not moved by someone who may not change the task', async () => {
    const world = makeWorld([task(1), change(2, 1, { done: true }, '@mallory:example.org')]);
    await session(world);
    expect(world.listed()).toEqual(['$1']);
  });

  it('reads back to where it was when it missed more than a sync brings', async () => {
    const world = makeWorld([raw(1)]);
    await session(world);
    world.receive([task(2), ...chatter(3, 250)], 20);
    await session(world);
    expect(world.listed()).toEqual(['$2']);
    expect(world.pages).toHaveLength(3);
  });

  it('says which rooms had too much to read, and reads on when asked', async () => {
    const world = makeWorld([raw(1)]);
    await session(world);
    world.receive([task(2), ...chatter(3, 1500)], 20);
    const tracker = new TaskTracker(world.mx);
    tracker.start();
    await world.sync();
    expect(world.listed()).toEqual([]);
    expect(tracker.getGaps()).toEqual([ROOM]);
    await tracker.readGaps();
    expect(world.listed()).toEqual(['$2']);
    expect(tracker.getGaps()).toEqual([]);
    tracker.stop();
  });

  it('tries again after a time without a connection', async () => {
    const world = makeWorld([raw(1)]);
    await session(world);
    world.receive([task(2), ...chatter(3, 50)], 20);
    world.setOffline(true);
    const tracker = new TaskTracker(world.mx);
    tracker.start();
    await world.sync();
    expect(world.listed()).toEqual([]);
    world.setOffline(false);
    await world.sync();
    expect(world.listed()).toEqual(['$2']);
    tracker.stop();
  });

  it('comes back to a task that could not be read before the app closed', async () => {
    const world = makeWorld([task(1)]);
    world.setOffline(true);
    await session(world);
    expect(world.listed()).toEqual([]);
    world.setOffline(false);
    await session(world);
    expect(world.listed()).toEqual(['$1']);
  });

  it('reads nothing in a room the person left', async () => {
    const world = makeWorld([task(1)]);
    world.leave();
    await session(world);
    expect(world.listed()).toEqual([]);
  });

  it('puts a task back that another device wrote over', async () => {
    const world = makeWorld([task(1)]);
    const tracker = new TaskTracker(world.mx);
    tracker.start();
    await world.sync();
    await world.mx.setAccountData(MY_TASKS_EVENT as never, { version: 1, items: [] } as never);
    await world.sync();
    expect(world.listed()).toEqual(['$1']);
    tracker.stop();
  });

  it('finds what this device itself sent', async () => {
    const world = makeWorld([raw(1)]);
    const tracker = new TaskTracker(world.mx);
    tracker.start();
    await world.sync();
    world.echo(task(2));
    await world.sync();
    expect(world.listed()).toEqual(['$2']);
    world.echo(change(3, 2, { done: true }));
    await world.sync();
    expect(world.listed()).toEqual([]);
    tracker.stop();
  });

  it('knows a new task before the account has it, and tells once', async () => {
    const world = makeWorld([raw(1), task(2)]);
    const tracker = new TaskTracker(world.mx);
    const told = vi.fn();
    tracker.subscribe(told);
    world.mx.setAccountData = vi.fn().mockReturnValue(Promise.race([]));
    tracker.add(world.room, '$2');
    tracker.add(world.room, '$2');
    expect(tracker.getFound()).toEqual([{ room_id: ROOM, event_id: '$2' }]);
    expect(told).toHaveBeenCalledTimes(1);
    expect(world.listed()).toEqual([]);
  });
});
