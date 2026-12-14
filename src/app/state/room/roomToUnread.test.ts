import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatrixClient, MatrixEvent, Room } from 'matrix-js-sdk';
import { roomHaveUnread } from '../../utils/room';
import { ownReceiptHandler, unreadAfterOwnReceipt } from './roomToUnread';

vi.mock('../../utils/room', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/room')>()),
  roomHaveUnread: vi.fn(),
  getUnreadInfo: (room: { roomId: string }) => ({ roomId: room.roomId, total: 0, highlight: 0 }),
  getNotificationType: () => 'default',
}));

const info = (total: number, highlight = 0) => ({ roomId: '!room', total, highlight });

describe('unreadAfterOwnReceipt', () => {
  it('keeps the remaining counts after a receipt for an earlier event or a thread', () => {
    expect(unreadAfterOwnReceipt(info(2, 1), false, false)).toEqual({
      type: 'PUT',
      unreadInfo: info(2, 1),
    });
  });

  it('keeps a room whose remaining unread messages the server does not count (notices)', () => {
    expect(unreadAfterOwnReceipt(info(0), false, true)).toEqual({
      type: 'PUT',
      unreadInfo: info(0),
    });
  });

  it('drops a room read to the end', () => {
    expect(unreadAfterOwnReceipt(info(0), false, false)).toEqual({
      type: 'DELETE',
      roomId: '!room',
    });
  });

  it('drops a muted room, counted or not', () => {
    expect(unreadAfterOwnReceipt(info(3), true, true)).toEqual({ type: 'DELETE', roomId: '!room' });
    expect(unreadAfterOwnReceipt(info(0), true, true)).toEqual({ type: 'DELETE', roomId: '!room' });
  });
});

describe('ownReceiptHandler', () => {
  const room = { roomId: '!room', isSpaceRoom: () => false } as unknown as Room;
  const mx = { getUserId: () => '@me:example.org' } as unknown as MatrixClient;
  const receipt = (userId: string) =>
    ({
      getContent: () => ({ $event: { 'm.read': { [userId]: { ts: 1 } } } }),
    } as unknown as MatrixEvent);

  beforeEach(() => {
    vi.mocked(roomHaveUnread).mockReset();
  });

  it('asks whether uncounted messages remain after an own receipt', () => {
    vi.mocked(roomHaveUnread).mockReturnValue(true);
    const setUnread = vi.fn();
    ownReceiptHandler(mx, setUnread)(receipt('@me:example.org'), room);
    expect(roomHaveUnread).toHaveBeenCalledWith(mx, room);
    expect(setUnread).toHaveBeenCalledWith({ type: 'PUT', unreadInfo: info(0) });
  });

  it('drops the room once nothing unread remains', () => {
    vi.mocked(roomHaveUnread).mockReturnValue(false);
    const setUnread = vi.fn();
    ownReceiptHandler(mx, setUnread)(receipt('@me:example.org'), room);
    expect(setUnread).toHaveBeenCalledWith({ type: 'DELETE', roomId: '!room' });
  });

  it("ignores other people's receipts", () => {
    const setUnread = vi.fn();
    ownReceiptHandler(mx, setUnread)(receipt('@them:example.org'), room);
    expect(setUnread).not.toHaveBeenCalled();
    expect(roomHaveUnread).not.toHaveBeenCalled();
  });
});
