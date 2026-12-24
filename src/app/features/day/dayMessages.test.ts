import { MatrixClient } from 'matrix-js-sdk';
import { describe, expect, it } from 'vitest';
import { dayMessageIds } from './dayMessages';

const withData = (data: Record<string, unknown>) =>
  ({
    getAccountData: (type: string) => data[type] && { getContent: () => data[type] },
  } as unknown as MatrixClient);

describe('dayMessageIds', () => {
  it('tells which messages are pages or appointments', () => {
    const mx = withData({
      'com.rimpo.note_pages': { version: 1, items: [{ room_id: '!r:x', event_id: '$page' }, null] },
      'com.rimpo.appointments': { version: 1, items: [{ room_id: '!r:x', event_id: '$dentist' }] },
      'com.rimpo.task_slots': { version: 1, items: [{ room_id: '!r:x', event_id: '$task' }] },
    });
    const ids = dayMessageIds(mx);
    expect(['$page', '$dentist', '$task'].map((id) => ids.has(id))).toEqual([true, true, false]);
  });

  it('takes lists that are missing or make no sense', () => {
    expect(dayMessageIds(withData({ 'com.rimpo.note_pages': { items: 'x' } })).size).toBe(0);
  });
});
