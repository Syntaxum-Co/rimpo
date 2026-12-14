import { describe, expect, it } from 'vitest';
import { unreadAfterOwnReceipt } from './roomToUnread';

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
