import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'events';
import { MatrixClient, MatrixEvent, MatrixEventEvent, Room, RoomEvent } from 'matrix-js-sdk';
import { getPollVotes } from './pollStore';

const RESPONSE = 'org.matrix.msc3381.poll.response';
const room = { roomId: '!r' } as Room;

const raw = (id: string, sender: string, answers: string[]) => ({
  event_id: id,
  room_id: '!r',
  type: RESPONSE,
  sender,
  origin_server_ts: 1,
  content: {
    'm.relates_to': { rel_type: 'm.reference', event_id: '$poll' },
    [RESPONSE]: { answers },
  },
});

const client = (pages: object[][]) => {
  const mx = Object.assign(new EventEmitter(), {
    getEventMapper: () => (event: object) => new MatrixEvent(event),
    decryptEventIfNeeded: vi.fn(async () => undefined),
    cancelPendingEvent: vi.fn(),
    sendEvent: vi.fn(async () => ({ event_id: '$sent' })),
    fetchRelations: vi.fn(async (_r, _e, _t, _y, opts: { from?: string }) => {
      const page = Number(opts.from ?? 0);
      return { chunk: pages[page], next_batch: pages[page + 1] ? `${page + 1}` : undefined };
    }),
  });
  return mx as typeof mx & MatrixClient;
};

const flush = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

describe('poll votes', () => {
  it('loads every page once it is watched, and adds what arrives later without repeats', async () => {
    const mx = client([[raw('$1', 'a', ['x'])], [raw('$2', 'b', ['x'])]]);
    const votes = getPollVotes(mx, room, '$poll');
    expect(mx.fetchRelations).not.toHaveBeenCalled();
    votes.subscribe(() => undefined);
    await flush();
    expect(votes.getState().status).toBe('ready');
    expect(votes.getState().relations.map(({ id }) => id)).toEqual(['$1', '$2']);

    mx.emit(RoomEvent.Timeline, new MatrixEvent(raw('$2', 'b', ['x'])), room, false, false, {});
    mx.emit(RoomEvent.Timeline, new MatrixEvent(raw('$3', 'c', ['x'])), room, false, false, {});
    expect(votes.getState().relations.map(({ id }) => id)).toEqual(['$1', '$2', '$3']);

    mx.emit(RoomEvent.Redaction, new MatrixEvent({ redacts: '$1' }), room);
    expect(votes.getState().relations.map(({ id }) => id)).toEqual(['$2', '$3']);
  });

  it('says so when it fails, and loads again when asked or after a gap', async () => {
    const mx = client([[raw('$1', 'a', ['x'])]]);
    mx.fetchRelations.mockRejectedValueOnce(new Error('offline'));
    const votes = getPollVotes(mx, room, '$poll');
    votes.subscribe(() => undefined);
    await flush();
    expect(votes.getState().status).toBe('failed');
    await votes.load();
    expect(votes.getState()).toMatchObject({ status: 'ready', incomplete: false });

    mx.emit(RoomEvent.TimelineReset, room, {}, false);
    await flush();
    expect(mx.fetchRelations).toHaveBeenCalledTimes(3);
  });

  it('is incomplete while a vote cannot be read, and counts it once it can', async () => {
    const mx = client([[{ ...raw('$1', 'a', []), type: 'm.room.encrypted' }]]);
    let failing = true;
    const event = new MatrixEvent({ ...raw('$1', 'a', ['x']) });
    event.isDecryptionFailure = () => failing;
    mx.getEventMapper = () => () => event;
    const votes = getPollVotes(mx, room, '$poll');
    votes.subscribe(() => undefined);
    await flush();
    expect(votes.getState().incomplete).toBe(true);
    failing = false;
    mx.emit(MatrixEventEvent.Decrypted, event);
    expect(votes.getState().incomplete).toBe(false);
    expect(votes.getState().relations).toHaveLength(1);
  });

  it('sends quick taps one at a time, ending on the last selection', async () => {
    const mx = client([[]]);
    const votes = getPollVotes(mx, room, '$poll');
    const build = (answers: string[]) => ({ type: RESPONSE, content: { answers } });
    votes.vote(['a'], build);
    votes.vote(['a', 'b'], build);
    votes.vote(['b'], build);
    expect(votes.getState().sending).toEqual(['b']);
    await flush();
    expect(mx.sendEvent.mock.calls.map((call: unknown[]) => call[2])).toEqual([
      { answers: ['a'] },
      { answers: ['b'] },
    ]);
    expect(votes.getState().sending).toBeUndefined();
  });

  it('takes a vote back when it could not be sent, and leaves nothing waiting', async () => {
    const mx = client([[]]);
    const event = { status: 'not_sent' };
    mx.sendEvent.mockRejectedValueOnce(Object.assign(new Error('offline'), { event }));
    const votes = getPollVotes(mx, room, '$poll');
    await votes.vote(['a'], () => ({ type: RESPONSE, content: {} }));
    expect(votes.getState()).toMatchObject({ sendFailed: true, sending: undefined });
    expect(mx.cancelPendingEvent).toHaveBeenCalledWith(event);
  });
});
