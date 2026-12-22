import { describe, expect, it } from 'vitest';
import { parseNotificationAction } from './androidNotifications';

describe('parseNotificationAction', () => {
  it('tells a reply from marking as read', () => {
    expect(parseNotificationAction({ id: 1, room: '!a:b', text: 'hi' })?.text).toBe('hi');
    expect(parseNotificationAction({ id: 1, room: '!a:b', text: null })).toEqual({
      id: 1,
      room: '!a:b',
      text: undefined,
    });
  });

  it('ignores anything else', () => {
    [undefined, null, 'x', {}, { id: '1', room: '!a:b' }, { id: 1 }].forEach((detail) =>
      expect(parseNotificationAction(detail)).toBeUndefined()
    );
  });
});
