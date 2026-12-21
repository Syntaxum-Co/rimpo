import { describe, expect, it, vi } from 'vitest';
import { MatrixEvent, ReceiptType } from 'matrix-js-sdk';
import { markRoomsRead, ReceiptClient } from './markRoomsRead';

const raw = (id: string, roomId: string) => ({
  event_id: id,
  room_id: roomId,
  type: 'm.room.message',
  sender: '@bob:server',
  origin_server_ts: 1,
  content: { body: 'x' },
});

const fakeClient = (overrides: Partial<ReceiptClient> = {}) => {
  const sendReadReceipt = vi.fn(async () => ({}));
  const client: ReceiptClient = {
    // The server's newest event, here a thread reply the client never loaded.
    createMessagesRequest: vi.fn(async (roomId: string) => ({
      chunk: [raw(`$newest-${roomId}`, roomId)],
      start: 's',
    })) as unknown as ReceiptClient['createMessagesRequest'],
    getRoom: vi.fn(() => null) as unknown as ReceiptClient['getRoom'],
    sendReadReceipt: sendReadReceipt as unknown as ReceiptClient['sendReadReceipt'],
    ...overrides,
  };
  return { client, sendReadReceipt };
};

describe('markRoomsRead', () => {
  it('sends an unthreaded receipt on each room’s newest server event', async () => {
    const { client, sendReadReceipt } = fakeClient();
    await markRoomsRead(client, ['!a', '!b'], false);
    expect(sendReadReceipt).toHaveBeenCalledTimes(2);
    const calls = sendReadReceipt.mock.calls as unknown as [MatrixEvent, ReceiptType, boolean][];
    expect(calls.map(([event]) => event.getId())).toEqual(['$newest-!a', '$newest-!b']);
    calls.forEach(([, type, unthreaded]) => {
      expect(type).toBe(ReceiptType.Read);
      expect(unthreaded).toBe(true);
    });
  });

  it('keeps receipts private when activity is hidden', async () => {
    const { client, sendReadReceipt } = fakeClient();
    await markRoomsRead(client, ['!a'], true);
    const calls = sendReadReceipt.mock.calls as unknown as [MatrixEvent, ReceiptType, boolean][];
    expect(calls[0][1]).toBe(ReceiptType.ReadPrivate);
  });

  it('falls back to the newest live event the client has', async () => {
    const live = new MatrixEvent(raw('$live', '!a'));
    const { client, sendReadReceipt } = fakeClient({
      createMessagesRequest: vi.fn(async () => {
        throw new Error('offline');
      }) as unknown as ReceiptClient['createMessagesRequest'],
      getRoom: vi.fn(() => ({
        getLastLiveEvent: () => live,
      })) as unknown as ReceiptClient['getRoom'],
    });
    await markRoomsRead(client, ['!a'], false);
    const calls = sendReadReceipt.mock.calls as unknown as [MatrixEvent, ReceiptType, boolean][];
    expect(calls[0][0]).toBe(live);
    expect(calls[0][2]).toBe(true);
  });

  it('fails when a receipt fails, after trying every room', async () => {
    const { client, sendReadReceipt } = fakeClient();
    sendReadReceipt.mockRejectedValueOnce(new Error('nope'));
    await expect(markRoomsRead(client, ['!a', '!b'], false)).rejects.toThrow();
    expect(sendReadReceipt).toHaveBeenCalledTimes(2);
  });
});
