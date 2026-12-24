import { QueryClient } from '@tanstack/react-query';
import { EventEmitter } from 'events';
import { MatrixClient, MatrixEvent, MatrixEventEvent, Room, RoomEvent } from 'matrix-js-sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  changePersonal,
  createPersonal,
  editReplacedBy,
  LoadedMessage,
  loadPersonal,
  personalQueryKey,
  watchPersonal,
} from './personalMessages';

vi.mock('../notes/notesRoom', () => ({ chooseNotesRoom: () => '!r' }));

const SERVER = 1_800_000_000_000;
const HOUR = 3_600_000;
const ME = '@me:x';
const text = (body: string) => ({ msgtype: 'm.text', body });
const editOf = (body: string) => ({
  ...text(`* ${body}`),
  'm.new_content': text(body),
  'm.relates_to': { rel_type: 'm.replace', event_id: '$1' },
});

const setup = () => {
  let count = 0;
  let edits: Record<string, unknown>[] = [];
  const mx = Object.assign(new EventEmitter(), {
    getSafeUserId: () => ME,
    getRoom: () => null,
    decryptEventIfNeeded: async () => undefined,
    sendMessage: async () => {
      count += 1;
      return { event_id: `$${count}` };
    },
    fetchRelations: async () => ({ chunk: edits }),
  }) as unknown as MatrixClient;
  const client = new QueryClient();
  const raw = (id: string, body: string, ts: number, txnId?: string) => ({
    event_id: id,
    type: 'm.room.message',
    sender: ME,
    room_id: '!r',
    origin_server_ts: ts,
    content: editOf(body),
    unsigned: txnId ? { transaction_id: txnId } : {},
  });
  return {
    mx,
    client,
    raw,
    /** The newest first, as the server answers. */
    onServer: (...events: Record<string, unknown>[]) => {
      edits = events;
    },
    hear: async (event: Record<string, unknown>) => {
      (mx as unknown as EventEmitter).emit(RoomEvent.Timeline, new MatrixEvent(event), {
        roomId: '!r',
      } as Room);
      await vi.advanceTimersByTimeAsync(0);
    },
    shown: () =>
      client.getQueryData<LoadedMessage>(personalQueryKey({ room_id: '!r', event_id: '$1' }))
        ?.message?.content.body,
  };
};

describe('personal messages', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['ahead', HOUR],
    ['behind', -HOUR],
  ])('follows the changes in order with a clock that is %s', async (_, off) => {
    vi.setSystemTime(SERVER + off);
    const { mx, client, raw, hear, shown, onServer } = setup();
    watchPersonal(mx, client);
    const ref = await createPersonal(mx, client, '!r', text('one'));
    await hear(raw('$a', 'two', SERVER + 1000));
    expect(shown()).toBe('two');
    const version = await changePersonal(mx, client, ref, editOf('three'), text('three'));
    expect(shown()).toBe('three');
    onServer(raw(version, 'three', SERVER + 2000), raw('$a', 'two', SERVER + 1000));
    await editReplacedBy(mx, client, ref, version, '$a', []);
    await hear(raw('$b', 'four', SERVER + 3000));
    expect(shown()).toBe('four');
  });

  it.each(['after', 'before'])(
    'takes another device’s change when sync brings its own %s the answer',
    async (order) => {
      vi.setSystemTime(SERVER + HOUR);
      const { mx, client, raw, hear, shown } = setup();
      watchPersonal(mx, client);
      const ref = await createPersonal(mx, client, '!r', text('one'));
      if (order === 'before') await hear(raw('$2', 'here', SERVER + 1000));
      await changePersonal(mx, client, ref, editOf('here'), text('here'));
      if (order === 'after') await hear(raw('$2', 'here', SERVER + 1000));
      await hear(raw('$other', 'there', SERVER + 2000));
      expect(shown()).toBe('there');
      // An older one that comes late changes nothing.
      await hear(raw('$late', 'long ago', SERVER + 500));
      expect(shown()).toBe('there');
    }
  );

  it('reads a message again when its keys come later than it', async () => {
    const { mx, client, raw } = setup();
    watchPersonal(mx, client);
    let event: MatrixEvent | undefined;
    let locked = true;
    Object.assign(mx, {
      fetchRoomEvent: async () => ({ ...raw('$1', '', SERVER), content: text('one') }),
      decryptEventIfNeeded: async (each: MatrixEvent) => {
        event = each;
        vi.spyOn(each, 'isDecryptionFailure').mockImplementation(() => locked);
      },
    });
    const ref = { room_id: '!r', event_id: '$1' };
    const read = () =>
      client.fetchQuery({
        queryKey: personalQueryKey(ref),
        queryFn: () => loadPersonal(mx, ref),
        staleTime: Infinity,
      });
    expect((await read()).state).toBe('locked');
    event?.emit(MatrixEventEvent.Decrypted, event);
    expect((await read()).state).toBe('locked');
    locked = false;
    event?.emit(MatrixEventEvent.Decrypted, event);
    expect(await read()).toMatchObject({ state: 'ready', message: { content: text('one') } });
  });

  it('finds the text that a change took the place of', async () => {
    const { mx, client, raw, onServer } = setup();
    const ref = { room_id: '!r', event_id: '$1' };
    const find = (base: string, tried: string[] = []) =>
      editReplacedBy(mx, client, ref, '$mine', base, tried);
    const mine = raw('$mine', 'mine', SERVER + 3);
    onServer(mine, raw('$theirs', 'theirs', SERVER + 2), raw('$old', 'old', SERVER + 1));
    expect(await find('$old')).toMatchObject({ id: '$theirs', content: text('theirs') });
    expect(await find('$theirs')).toBeUndefined();
    // Sent from here before, without an answer.
    onServer(mine, raw('$lost', 'min', SERVER + 2, 'txn'), raw('$old', 'old', SERVER + 1));
    expect(await find('$old', ['txn'])).toBeUndefined();
    onServer(mine);
    expect(await find('$1')).toBeUndefined();
  });
});
