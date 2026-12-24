import { describe, expect, it, vi } from 'vitest';
import { ClientEvent, MatrixClient, MatrixEvent } from 'matrix-js-sdk';
import {
  AccountListError,
  APPOINTMENTS,
  changeList,
  currentList,
  holdsListChange,
  listChangesVersion,
  NOTE_PAGES,
  parseList,
  TASK_SLOTS,
  watchListChanges,
  writeList,
} from './accountList';

const NOW = 1_800_000_000_000;
const slot = (id: number, start = NOW + id * 1000) => ({
  room_id: '!r:x',
  event_id: `$${id}`,
  start_ts: start,
  end_ts: start + 3_600_000,
});

describe('account lists', () => {
  it('reads only whole entries, once each', () => {
    const items = [slot(1), slot(1), { ...slot(2), end_ts: 5 }, { event_id: '$3' }, null, 'x'];
    expect(parseList(TASK_SLOTS, { version: 1, items })).toEqual([slot(1)]);
    expect(parseList(TASK_SLOTS, { version: 2, items: [slot(1)] })).toEqual([]);
    expect(parseList(TASK_SLOTS, undefined)).toEqual([]);
  });

  it('keeps IDs and times only', () => {
    const titled = { ...slot(1), title: 'Dentist' } as ReturnType<typeof slot>;
    const { items } = changeList(APPOINTMENTS, undefined, { set: titled }, NOW);
    expect(items).toEqual([slot(1)]);
  });

  it('replaces and removes an entry', () => {
    const one = changeList(TASK_SLOTS, undefined, { set: slot(1) }, NOW);
    const moved = changeList(TASK_SLOTS, one, { set: slot(1, NOW + 9_000_000) }, NOW);
    expect(moved.items).toEqual([slot(1, NOW + 9_000_000)]);
    expect(changeList(TASK_SLOTS, moved, { remove: slot(1) }, NOW).items).toEqual([]);
  });

  it('makes room by dropping what is over the longest, and nothing else', () => {
    const over = slot(500, NOW - 90_000_000);
    const items = [over, ...Array.from({ length: 99 }, (_, i) => slot(i))];
    const next = changeList(TASK_SLOTS, { version: 1, items }, { set: slot(900) }, NOW).items;
    expect(next).toHaveLength(100);
    expect(next.some(({ event_id: id }) => id === over.event_id)).toBe(false);
    expect(() =>
      changeList(TASK_SLOTS, { version: 1, items: next }, { set: slot(901) }, NOW)
    ).toThrow(AccountListError);
  });

  it('never drops a page', () => {
    const items = Array.from({ length: 100 }, (_, i) => ({ room_id: '!r:x', event_id: `$${i}` }));
    expect(() =>
      changeList(
        NOTE_PAGES,
        { version: 1, items },
        { set: { room_id: '!r:x', event_id: '$n' } },
        NOW
      )
    ).toThrow(AccountListError);
  });

  it('leaves a list from a newer version alone', () => {
    expect(() => changeList(TASK_SLOTS, { version: 2 }, { set: slot(1) }, NOW)).toThrow(
      AccountListError
    );
  });

  it('stays under the size of an event with the longest IDs', () => {
    const id = (sigil: string, i: number) => `${sigil}${`${i}`.padStart(254, 'x')}`;
    const items = Array.from({ length: 100 }, (_, i) => ({
      room_id: id('!', i),
      event_id: id('$', i),
      start_ts: 8.64e15 - 1,
      end_ts: 8.64e15,
    }));
    expect(JSON.stringify({ version: 1, items }).length).toBeLessThan(64_000);
  });

  it('knows whether a change is there', () => {
    const content = { version: 1, items: [slot(1)] };
    expect(holdsListChange(TASK_SLOTS, content, { set: slot(1) })).toBe(true);
    expect(holdsListChange(TASK_SLOTS, content, { remove: slot(1) })).toBe(false);
    expect(holdsListChange(TASK_SLOTS, content, { remove: slot(2) })).toBe(true);
  });
});

/** A homeserver whose sync only arrives when told to. */
const slowServer = () => {
  let kept: unknown;
  let synced: unknown;
  let refuse = false;
  const listeners: ((event: MatrixEvent) => void)[] = [];
  const mx = {
    getSafeUserId: () => '@me:x',
    getAccountData: () => synced && new MatrixEvent({ type: TASK_SLOTS.type, content: synced }),
    setAccountDataRaw: async (_: string, content: unknown) => {
      if (refuse) throw new Error('refused');
      kept = content;
    },
    http: { authedRequest: async () => kept },
    on: (name: string, listener: (event: MatrixEvent) => void) => {
      if (name === ClientEvent.AccountData) listeners.push(listener);
    },
  } as unknown as MatrixClient;
  return {
    mx,
    refuse: () => {
      refuse = true;
    },
    content: () => kept,
    sync: (content: unknown = kept) => {
      synced = content;
      const event = new MatrixEvent({ type: TASK_SLOTS.type, content: content as object });
      listeners.forEach((listener) => listener(event));
    },
  };
};

describe('changes on their way', () => {
  it('shows a change at once, and until sync brings it', async () => {
    const { mx, sync } = slowServer();
    const told = vi.fn();
    watchListChanges(mx, told);
    const write = writeList(mx, TASK_SLOTS, { set: slot(1) });
    expect(told).toHaveBeenCalled();
    expect(currentList(mx, TASK_SLOTS)).toEqual([slot(1)]);
    await write;
    expect(currentList(mx, TASK_SLOTS)).toEqual([slot(1)]);
    // An older list, from before the change.
    sync({ version: 1, items: [slot(2)] });
    expect(currentList(mx, TASK_SLOTS)).toEqual([slot(2), slot(1)]);
    sync({ version: 1, items: [slot(2), slot(1)] });
    // Settled: what another device says next counts.
    sync({ version: 1, items: [slot(2)] });
    expect(currentList(mx, TASK_SLOTS)).toEqual([slot(2)]);
  });

  it('moves and removes an entry that sync has not brought yet', async () => {
    const { mx, content } = slowServer();
    const moved = slot(1, NOW + 9_000_000);
    const writes = [
      writeList(mx, TASK_SLOTS, { set: slot(1) }),
      writeList(mx, TASK_SLOTS, { set: moved }),
    ];
    expect(currentList(mx, TASK_SLOTS)).toEqual([moved]);
    writes.push(writeList(mx, TASK_SLOTS, { remove: moved }));
    expect(currentList(mx, TASK_SLOTS)).toEqual([]);
    await Promise.all(writes);
    expect(currentList(mx, TASK_SLOTS)).toEqual([]);
    expect(content()).toEqual({ version: 1, items: [] });
  });

  it('tells of a list that arrives before anybody watches', () => {
    const { mx, sync } = slowServer();
    const before = listChangesVersion(mx);
    sync({ version: 1, items: [slot(1)] });
    expect(listChangesVersion(mx)).not.toBe(before);
    expect(currentList(mx, TASK_SLOTS)).toEqual([slot(1)]);
  });

  it('keeps a change the server took but could not be checked', async () => {
    const { mx, content } = slowServer();
    const read = vi.spyOn(mx.http, 'authedRequest');
    read.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('offline'));
    await writeList(mx, TASK_SLOTS, { set: slot(1) });
    expect(content()).toEqual({ version: 1, items: [slot(1)] });
    expect(currentList(mx, TASK_SLOTS)).toEqual([slot(1)]);
  });

  it('takes back a change the server refused', async () => {
    const { mx, refuse } = slowServer();
    refuse();
    await expect(writeList(mx, TASK_SLOTS, { set: slot(1) })).rejects.toThrow('refused');
    expect(currentList(mx, TASK_SLOTS)).toEqual([]);
  });
});
