import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from 'jotai';
import { MatrixClient, MatrixError, Room } from 'matrix-js-sdk';
import {
  cancelScheduled,
  changeScheduled,
  checkSchedulingSupport,
  JotaiStore,
  refreshScheduled,
  scheduleMessage,
} from './scheduler';
import {
  scheduledMessagesAtom,
  schedulingSupportAtom,
  stoppedMessagesAtom,
} from './scheduledState';

const HOUR = 3_600_000;
const refuse = (status: number, errcode: string) => new MatrixError({ errcode }, status);
const content = { msgtype: 'm.text', body: 'Good morning' };

type Held = { delay_id: string; room_id: string; delay_ms: number; content: typeof content };

/** A homeserver with delayed events. `fail` breaks a request before or after it takes effect. */
const createServer = () => {
  const server = {
    flag: true as boolean | undefined,
    offline: false,
    encrypted: false,
    held: [] as Held[],
    puts: 0,
    requests: [] as string[],
    fail: undefined as { on: string; error: Error; applied?: boolean } | undefined,
  };
  const handle = (method: string, path: string, query: any, body: any): unknown => {
    if (path === '/_matrix/client/versions') {
      return { versions: ['v1.12'], unstable_features: { 'org.matrix.msc4140': server.flag } };
    }
    if (path === '/delayed_events') {
      return {
        delayed_events: server.held.map((held) => ({
          ...held,
          type: 'm.room.message',
          delayed_since_ts: Date.now(),
        })),
      };
    }
    if (path.includes('/delayed_event/')) {
      server.puts += 1;
      const delayId = `d${server.puts}`;
      server.held.push({
        delay_id: delayId,
        room_id: '!r:x',
        delay_ms: body.delay_ms,
        content: body.content,
      });
      return { delay_id: delayId };
    }
    const id = path.match(/^\/delayed_events\/(.+)\/cancel$/)?.[1];
    if (!server.held.some((held) => held.delay_id === id)) throw refuse(404, 'M_NOT_FOUND');
    server.held = server.held.filter((held) => held.delay_id !== id);
    return {};
  };
  let known = false;
  const room = { roomId: '!r:x', hasEncryptionStateEvent: () => known } as unknown as Room;
  const mx = {
    http: {
      authedRequest: async (method: string, path: string, query: unknown, body: unknown) => {
        server.requests.push(`${method} ${path}`);
        if (server.offline) throw new Error('offline');
        const { fail } = server;
        if (fail && path.includes(fail.on)) {
          server.fail = undefined;
          if (fail.applied) handle(method, path, query, body);
          throw fail.error;
        }
        return handle(method, path, query, body);
      },
    },
    fetchCapabilities: async () => ({}),
    getCrypto: () => undefined,
    getRoom: () => room,
    getStateEvent: async () => {
      if (server.encrypted) return { algorithm: 'm.megolm.v1.aes-sha2' };
      throw refuse(404, 'M_NOT_FOUND');
    },
    makeTxnId: () => 'txn',
  } as unknown as MatrixClient;
  return {
    server,
    mx,
    room,
    hearOfEncryption: () => {
      known = true;
    },
  };
};

let store: JotaiStore;
let context: ReturnType<typeof createServer>;
const failure = (name: string) => expect.objectContaining({ failure: name });

beforeEach(() => {
  const storage = new Map<string, string>([['cinny_user_id', '@me:x']]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  store = createStore();
  store.set(schedulingSupportAtom, { state: 'on', maxDelay: 24 * HOUR });
  context = createServer();
});
afterEach(() => vi.unstubAllGlobals());

const schedule = (inHours = 1) =>
  scheduleMessage(context.mx, store, context.room, content, Date.now() + inHours * HOUR);

describe('support', () => {
  it('is asked again until it is on, so that turning it on is noticed', async () => {
    const { mx, server } = context;
    server.flag = false;
    expect(await checkSchedulingSupport(mx, store)).toEqual({ state: 'off' });
    server.offline = true;
    expect(await checkSchedulingSupport(mx, store)).toEqual({ state: 'unknown' });
    expect(store.get(schedulingSupportAtom)).toEqual({ state: 'unknown' });
    server.offline = false;
    server.flag = true;
    expect(await checkSchedulingSupport(mx, store)).toEqual({ state: 'on' });
    const asked = server.requests.length;
    await checkSchedulingSupport(mx, store);
    expect(server.requests).toHaveLength(asked);
  });
});

describe('scheduling', () => {
  it('hands the text to the server, once', async () => {
    await schedule();
    expect(context.server.held).toHaveLength(1);
    expect(store.get(scheduledMessagesAtom)).toHaveLength(1);
    // Never the ordinary send request, which some servers would carry out at once.
    expect(context.server.requests.some((request) => request.includes('/send/'))).toBe(false);
  });

  it('sends nothing for an encrypted room, even when only the server knows', async () => {
    context.server.encrypted = true;
    await expect(schedule()).rejects.toEqual(failure('encrypted'));
    expect(context.server.puts).toBe(0);
  });

  it('refuses a time that is over or too far away', async () => {
    await expect(schedule(-1)).rejects.toEqual(failure('past'));
    await expect(schedule(25)).rejects.toEqual(failure('too_late'));
    expect(context.server.puts).toBe(0);
  });

  it('says why the server refused', async () => {
    const { server } = context;
    const refused = async (error: Error) => {
      server.fail = { on: '/delayed_event/', error };
      return schedule().catch((e) => e.failure);
    };
    expect(await refused(refuse(400, 'ORG.MATRIX.MSC4140_DELAY_TOO_LARGE'))).toBe('too_late');
    expect(await refused(refuse(429, 'M_LIMIT_EXCEEDED'))).toBe('busy');
    server.flag = false;
    expect(await refused(refuse(403, 'M_FORBIDDEN'))).toBe('off');
    expect(server.held).toEqual([]);
  });

  it('does not schedule twice when only the answer was lost', async () => {
    const { server } = context;
    server.fail = { on: '/delayed_event/', error: new Error('network'), applied: true };
    await schedule();
    expect(server.held).toHaveLength(1);

    const load = context.mx.http.authedRequest;
    server.held = [];
    // The list can't be read either: not known, and said so.
    context.mx.http.authedRequest = (async (...args: Parameters<typeof load>) => {
      if (args[1] === '/delayed_events') throw new Error('network');
      const answer = await load(...args);
      if (args[1].includes('/delayed_event/')) throw new Error('network');
      return answer;
    }) as typeof load;
    await expect(schedule()).rejects.toEqual(failure('failed'));
    context.mx.http.authedRequest = load;
    await schedule();
    expect(server.held).toHaveLength(1);
  });
});

describe('changing', () => {
  const change = (body: string) => {
    const [message] = store.get(scheduledMessagesAtom);
    return changeScheduled(
      context.mx,
      store,
      context.room,
      message,
      { ...content, body },
      Date.now() + 2 * HOUR
    );
  };
  const bodies = () => context.server.held.map((held) => held.content.body);

  it('replaces the message', async () => {
    await schedule();
    await change('Good evening');
    expect(bodies()).toEqual(['Good evening']);
    expect(store.get(stoppedMessagesAtom)).toEqual([]);
  });

  it('schedules nothing when the message was already sent', async () => {
    await schedule();
    context.server.held = [];
    await expect(change('Good evening')).rejects.toEqual(failure('gone'));
    expect(context.server.held).toEqual([]);
    expect(store.get(stoppedMessagesAtom)).toEqual([]);
  });

  it('keeps the new text when the second step fails, and goes on from there', async () => {
    await schedule();
    const [message] = store.get(scheduledMessagesAtom);
    context.server.fail = { on: '/delayed_event/', error: refuse(429, 'M_LIMIT_EXCEEDED') };
    await expect(change('Good evening')).rejects.toEqual(failure('busy'));
    expect(bodies()).toEqual([]);
    expect(store.get(stoppedMessagesAtom)[0].content.body).toBe('Good evening');
    expect(localStorage.getItem('rimpo.unscheduledMessages')).toContain('Good evening');

    store.set(scheduledMessagesAtom, [message]);
    await change('Good night');
    expect(bodies()).toEqual(['Good night']);
    expect(store.get(stoppedMessagesAtom)).toEqual([]);
    expect(localStorage.getItem('rimpo.unscheduledMessages')).toBeNull();
  });

  it('never has two waiting when the answer to the first step is lost', async () => {
    await schedule();
    const [message] = store.get(scheduledMessagesAtom);
    context.server.fail = { on: '/cancel', error: new Error('network') };
    await expect(change('Good evening')).rejects.toEqual(failure('failed'));
    expect(bodies()).toEqual(['Good morning']);
    store.set(scheduledMessagesAtom, [message]);
    context.server.fail = { on: '/cancel', error: new Error('network'), applied: true };
    await expect(change('Good evening')).rejects.toEqual(failure('failed'));
    expect(bodies()).toEqual([]);
    store.set(scheduledMessagesAtom, [message]);
    await change('Good evening');
    expect(bodies()).toEqual(['Good evening']);
  });
});

describe('cancelling', () => {
  it('says when it was too late', async () => {
    await schedule();
    const [message] = store.get(scheduledMessagesAtom);
    await cancelScheduled(context.mx, store, message);
    expect(context.server.held).toEqual([]);
    await expect(cancelScheduled(context.mx, store, message)).rejects.toEqual(failure('gone'));
  });
});

describe('a room that becomes encrypted', () => {
  it('cancels what waits there and keeps the text in memory only', async () => {
    await schedule();
    context.hearOfEncryption();
    await refreshScheduled(context.mx, store);
    expect(context.server.held).toEqual([]);
    expect(store.get(scheduledMessagesAtom)).toEqual([]);
    expect(store.get(stoppedMessagesAtom)).toMatchObject([{ reason: 'encrypted', content }]);
    expect(localStorage.getItem('rimpo.unscheduledMessages')).toBeNull();
  });
});
