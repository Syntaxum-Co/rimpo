import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18next';
import { ClientEvent, MatrixClient, Room } from 'matrix-js-sdk';
import {
  chooseNotesRoom,
  isNotesRoom,
  leaveSpareNotesRooms,
  NOTES_MARKER_EVENT,
  NOTES_ROOM_EVENT,
  notesRoomName,
  openNotesRoom,
  parseNotesRoom,
} from './notesRoom';

const ME = '@me:example.org';
const BOB = '@bob:example.org';

type RoomOptions = {
  ts?: number;
  creator?: string;
  marker?: string | null;
  membership?: string;
  encrypted?: boolean;
  others?: Record<string, string>;
  joined?: number;
  invited?: number;
  replaced?: boolean;
  events?: string[];
};
const makeRoom = (roomId: string, options: RoomOptions = {}): Room => {
  const { ts = 1, creator = ME, marker = ME, membership = 'join', encrypted = true } = options;
  const { others = {}, joined = 1, invited = 0, replaced, events = ['m.room.create'] } = options;
  const event = (sender: string, content = {}) => ({
    getSender: () => sender,
    getContent: () => content,
    getTs: () => ts,
  });
  const state: Record<string, unknown> = {
    'm.room.create': event(creator),
    ...(marker && { [NOTES_MARKER_EVENT]: event(marker, { version: 1 }) }),
    ...(replaced && { 'm.room.tombstone': event(ME) }),
  };
  return {
    roomId,
    getMyMembership: () => membership,
    hasEncryptionStateEvent: () => encrypted,
    getJoinedMemberCount: () => joined,
    getInvitedMemberCount: () => invited,
    getLiveTimeline: () => ({ getEvents: () => events.map((type) => ({ getType: () => type })) }),
    currentState: {
      getStateEvents: (type: string) => state[type] ?? null,
      getMembers: () =>
        Object.entries({ [ME]: 'join', ...others }).map(([userId, member]) => ({
          userId,
          membership: member,
        })),
    },
  } as unknown as Room;
};

/** One device. `server` is shared by the devices of a test. */
type Server = { pointer?: unknown; rooms: Map<string, Room>; writes: number };
const makeServer = (pointer?: unknown, ...rooms: Room[]): Server => ({
  pointer,
  rooms: new Map(rooms.map((room) => [room.roomId, room])),
  writes: 0,
});
const makeDevice = (server: Server) => {
  let synced = new Map(server.rooms);
  let account = server.pointer;
  const listeners = new Set<() => void>();
  const sync = () => {
    synced = new Map(server.rooms);
    account = server.pointer;
    [...listeners].forEach((listener) => listener());
  };
  const created: any[] = [];
  const mx = {
    getSafeUserId: () => ME,
    getUserId: () => ME,
    getRoom: (id: string) => synced.get(id) ?? null,
    getRooms: () => [...synced.values()],
    getAccountData: (type: string) =>
      type === NOTES_ROOM_EVENT && account ? { getContent: () => account } : undefined,
    http: {
      authedRequest: vi.fn(async () => {
        if (!server.pointer) throw Object.assign(new Error('none'), { errcode: 'M_NOT_FOUND' });
        return server.pointer;
      }),
    },
    getJoinedRooms: async () => ({
      joined_rooms: [...server.rooms.values()]
        .filter((room) => room.getMyMembership() === 'join')
        .map(({ roomId }) => roomId),
    }),
    createRoom: vi.fn(async (options: unknown) => {
      created.push(options);
      const roomId = `!new${server.rooms.size}`;
      server.rooms.set(roomId, makeRoom(roomId, { ts: 1000 + server.rooms.size }));
      window.setTimeout(sync, 5);
      return { room_id: roomId };
    }),
    setAccountData: vi.fn(async (_type: string, content: unknown) => {
      Object.assign(server, { pointer: content, writes: server.writes + 1 });
      sync();
    }),
    leave: vi.fn(async (roomId: string) => {
      server.rooms.delete(roomId);
    }),
    on: (type: string, listener: () => void) =>
      type === ClientEvent.Sync && listeners.add(listener),
    removeListener: (_type: string, listener: () => void) => listeners.delete(listener),
  };
  return { mx: mx as unknown as MatrixClient, spies: mx, created, sync };
};
const pointer = (roomId: string) => ({ version: 1, room_id: roomId });

beforeEach(() => vi.stubGlobal('window', globalThis));
afterEach(() => vi.unstubAllGlobals());

describe('parseNotesRoom', () => {
  it('reads only an ID of the version it knows', () => {
    expect(parseNotesRoom(pointer('!a'))).toBe('!a');
    [
      undefined,
      {},
      { version: 2, room_id: '!a' },
      { version: 1, room_id: 7 },
      pointer('#a'),
    ].forEach((content) => expect(parseNotesRoom(content)).toBeUndefined());
    expect(parseNotesRoom(pointer(`!${'a'.repeat(300)}`))).toBeUndefined();
  });
});

describe('isNotesRoom', () => {
  it('is an encrypted room of one, made and marked by its owner', () => {
    expect(isNotesRoom(makeRoom('!a'), ME)).toBe(true);
    expect(isNotesRoom(makeRoom('!a', { others: { [BOB]: 'leave' } }), ME)).toBe(true);
  });

  it.each<[string, RoomOptions]>([
    ['someone joined', { others: { [BOB]: 'join' } }],
    ['someone is invited', { others: { [BOB]: 'invite' } }],
    ['the server counts another member', { joined: 2 }],
    ['the server counts an invitation', { invited: 1 }],
    ['it was left', { membership: 'leave' }],
    ['someone else made it', { creator: BOB }],
    ['someone else marked it', { marker: BOB }],
    ['it has no mark', { marker: null }],
    ['it is not encrypted', { encrypted: false }],
    ['it was replaced', { replaced: true }],
  ])('is not when %s', (_name, options) => {
    expect(isNotesRoom(makeRoom('!a', options), ME)).toBe(false);
  });
});

describe('chooseNotesRoom', () => {
  it('takes the room the account names over an older one', () => {
    const server = makeServer(pointer('!b'), makeRoom('!a', { ts: 1 }), makeRoom('!b', { ts: 2 }));
    expect(chooseNotesRoom(makeDevice(server).mx)).toBe('!b');
  });

  it('falls back to the oldest marked room, the same on every device', () => {
    const rooms = [
      makeRoom('!b', { ts: 2 }),
      makeRoom('!a', { ts: 1 }),
      makeRoom('!c', { marker: null }),
    ];
    expect(chooseNotesRoom(makeDevice(makeServer(undefined, ...rooms)).mx)).toBe('!a');
    expect(chooseNotesRoom(makeDevice(makeServer(pointer('!gone'), ...rooms)).mx)).toBe('!a');
    expect(chooseNotesRoom(makeDevice(makeServer()).mx)).toBeUndefined();
  });
});

describe('openNotesRoom', () => {
  it('waits for the encryption of a new room, so no note goes in the clear', async () => {
    const server = makeServer();
    const { mx, spies, sync } = makeDevice(server);
    spies.createRoom.mockImplementation(async () => {
      server.rooms.set('!new', makeRoom('!new', { encrypted: false }));
      return { room_id: '!new' };
    });
    let opened: string | undefined;
    const opening = openNotesRoom(mx, 'Notes').then((roomId) => {
      opened = roomId;
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    expect(spies.setAccountData).toHaveBeenCalled();
    expect(opened).toBeUndefined();

    server.rooms.set('!new', makeRoom('!new'));
    sync();
    await opening;
    expect(opened).toBe('!new');
  });

  it('opens the known room without asking the server', async () => {
    const { mx, spies } = makeDevice(makeServer(pointer('!a'), makeRoom('!a')));
    expect(await openNotesRoom(mx, 'Notes')).toBe('!a');
    expect(spies.http.authedRequest).not.toHaveBeenCalled();
  });

  it('creates it once, private, encrypted and for its members only', async () => {
    const server = makeServer();
    const { mx, created } = makeDevice(server);
    const [first, second] = await Promise.all([
      openNotesRoom(mx, 'Notes'),
      openNotesRoom(mx, 'Notes'),
    ]);
    expect(first).toBe(second);
    expect(created).toHaveLength(1);
    expect(server.pointer).toEqual(pointer(first));
    const [options] = created;
    const state = Object.fromEntries(options.initial_state.map((e: any) => [e.type, e.content]));
    expect(state['m.room.encryption'].algorithm).toBe('m.megolm.v1.aes-sha2');
    expect(state['m.room.join_rules'].join_rule).toBe('invite');
    expect(state['m.room.history_visibility'].history_visibility).toBe('joined');
    expect(options.creation_content['m.federate']).toBe(false);
    expect(options.visibility ?? 'private').toBe('private');
    expect(options.invite).toBeUndefined();
  });

  it('waits for a room another device just created instead of making a second', async () => {
    const server = makeServer();
    const { mx, created, sync } = makeDevice(server);
    server.rooms.set('!theirs', makeRoom('!theirs'));
    server.pointer = pointer('!theirs');
    setTimeout(sync, 10);
    expect(await openNotesRoom(mx, 'Notes')).toBe('!theirs');
    expect(created).toHaveLength(0);
  });

  it('opens the other device’s room when that one had the last word', async () => {
    const server = makeServer();
    const { mx, spies } = makeDevice(server);
    const write = spies.setAccountData.getMockImplementation()!;
    spies.setAccountData.mockImplementationOnce(async (type, content) => {
      server.rooms.set('!theirs', makeRoom('!theirs'));
      await write(type, content);
      server.pointer = pointer('!theirs');
      await write(type, server.pointer);
    });
    expect(await openNotesRoom(mx, 'Notes')).toBe('!theirs');
  });

  it.each<[string, Room[]]>([
    ['was left', [makeRoom('!old', { membership: 'leave' })]],
    ['no longer exists', []],
    ['has someone else in it', [makeRoom('!old', { others: { [BOB]: 'join' } })]],
  ])('starts again when the named room %s', async (_name, rooms) => {
    const server = makeServer(pointer('!old'), ...rooms);
    const { mx } = makeDevice(server);
    const roomId = await openNotesRoom(mx, 'Notes');
    expect(roomId).not.toBe('!old');
    expect(server.pointer).toEqual(pointer(roomId));
  });

  it('adopts a marked room when the account lost its pointer', async () => {
    const server = makeServer(undefined, makeRoom('!a'));
    const { mx, created } = makeDevice(server);
    expect(await openNotesRoom(mx, 'Notes')).toBe('!a');
    expect(created).toHaveLength(0);
    expect(server.pointer).toEqual(pointer('!a'));
  });

  it('never overwrites what a newer version wrote', async () => {
    const server = makeServer({ version: 2, somewhere: 'else' });
    const { mx, created } = makeDevice(server);
    await expect(openNotesRoom(mx, 'Notes')).rejects.toThrow();
    expect(created).toHaveLength(0);
    expect(server.writes).toBe(0);
  });

  it('fails without creating anything when the server can’t be asked', async () => {
    const { mx, spies, created } = makeDevice(makeServer());
    spies.http.authedRequest.mockRejectedValueOnce(new Error('offline'));
    await expect(openNotesRoom(mx, 'Notes')).rejects.toThrow('offline');
    expect(created).toHaveLength(0);
  });
});

describe('leaveSpareNotesRooms', () => {
  const HOUR = 60 * 60_000;
  const run = async (kept: unknown, spare: RoomOptions) => {
    const server = makeServer(kept, makeRoom('!kept'), makeRoom('!spare', spare));
    const { mx, spies } = makeDevice(server);
    await leaveSpareNotesRooms(mx, undefined, HOUR);
    return spies.leave.mock.calls.map(([roomId]) => roomId);
  };

  it('leaves an unused second room', async () => {
    expect(await run(pointer('!kept'), {})).toEqual(['!spare']);
  });

  it.each<[string, unknown, RoomOptions]>([
    [
      'something was written in it',
      pointer('!kept'),
      { events: ['m.room.create', 'm.room.encrypted'] },
    ],
    ['its whole history is not known', pointer('!kept'), { events: [] }],
    ['it is new and may be about to be kept', pointer('!kept'), { ts: HOUR - 1000 }],
    ['the account names no room', undefined, {}],
    ['the named room is not usable', pointer('!gone'), {}],
    ['it is not marked as notes', pointer('!kept'), { marker: null }],
  ])('keeps it when %s', async (_name, kept, spare) => {
    expect(await run(kept, spare)).toEqual([]);
  });
});

describe('notesRoomName', () => {
  it('names the room in the app language, and only while nobody else is in it', async () => {
    const server = makeServer(
      undefined,
      makeRoom('!own'),
      makeRoom('!shared', { others: { [BOB]: 'join' }, joined: 2 })
    );
    const { mx } = makeDevice(server);
    expect(notesRoomName(mx, '!own')).toBeNull();
    await i18n.init({
      lng: 'en',
      resources: { en: { translation: { SelfChat: { title: 'Me' } } } },
    });
    expect(notesRoomName(mx, '!own')).toBe('Me');
    expect(notesRoomName(mx, '!shared')).toBeNull();
    expect(notesRoomName(mx, '!unknown')).toBeNull();
  });
});
