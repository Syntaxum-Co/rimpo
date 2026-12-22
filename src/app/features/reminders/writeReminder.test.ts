import { MatrixClient, MatrixError } from 'matrix-js-sdk';
import { describe, expect, it, vi } from 'vitest';
import { parseReminders, Reminder } from './reminderList';
import { writeReminder } from './writeReminder';

const reminder = (id: string, due = 2000): Reminder => ({
  room_id: '!r:x',
  event_id: `$${id}`,
  due_ts: due,
  created_ts: 1000,
});

/** A server's account data, and devices that read and write it. */
const server = (content?: unknown) => {
  const state = { content };
  const device = () => {
    const get = vi.fn(async () => {
      if (state.content === undefined) throw new MatrixError({ errcode: 'M_NOT_FOUND' }, 404);
      return state.content;
    });
    const put = vi.fn(async (_type: string, next: unknown) => {
      state.content = next;
      return {};
    });
    const mx = {
      getSafeUserId: () => '@me:x',
      http: { authedRequest: get },
      setAccountDataRaw: put,
    } as unknown as MatrixClient;
    return { mx, get, put };
  };
  const ids = () => parseReminders(state.content).map((item) => item.event_id);
  return { state, device, ids };
};

describe('writing a reminder', () => {
  it('starts the list, and keeps what this device has not synced', async () => {
    const { state, device, ids } = server();
    const { mx } = device();
    await writeReminder(mx, { type: 'set', reminder: reminder('a') });
    state.content = { version: 1, items: [reminder('other')] };
    await writeReminder(mx, { type: 'set', reminder: reminder('b') });
    expect(ids()).toEqual(['$other', '$b']);
  });

  it('does not lose either of two changes made here at once', async () => {
    const { device, ids } = server();
    const { mx } = device();
    await Promise.all([
      writeReminder(mx, { type: 'set', reminder: reminder('a') }),
      writeReminder(mx, { type: 'set', reminder: reminder('b') }),
    ]);
    expect(ids()).toEqual(['$a', '$b']);
  });

  it('makes its change again when another device wrote over it', async () => {
    const { state, device, ids } = server({ version: 1, items: [] });
    const { mx, put } = device();
    put.mockImplementationOnce(async () => {
      // The other device read the list before this write and saved its own after it.
      state.content = { version: 1, items: [reminder('theirs')] };
      return {};
    });
    await writeReminder(mx, { type: 'set', reminder: reminder('mine') });
    expect(ids()).toEqual(['$theirs', '$mine']);
  });

  it('writes nothing over a newer format, or when the list can not be read', async () => {
    const newer = server({ version: 2, items: [] });
    const first = newer.device();
    await expect(
      writeReminder(first.mx, { type: 'set', reminder: reminder('a') })
    ).rejects.toThrow();
    expect(first.put).not.toHaveBeenCalled();

    const { device } = server({ version: 1, items: [] });
    const offline = device();
    offline.get.mockRejectedValueOnce(new Error('offline'));
    const change = { type: 'set' as const, reminder: reminder('a') };
    await expect(writeReminder(offline.mx, change)).rejects.toThrow('offline');
    expect(offline.put).not.toHaveBeenCalled();
    // A failure doesn't hold up the next one.
    await writeReminder(offline.mx, change);
  });
});
