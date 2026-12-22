import { describe, expect, it } from 'vitest';
import { ConditionKind, IPushRules, MatrixClient, MatrixEvent, Room } from 'matrix-js-sdk';
import { PushProcessor } from 'matrix-js-sdk/lib/pushprocessor';
import { notifiesByRules } from './pollNotify';

const START = 'org.matrix.msc3381.poll.start';

const rule = (id: string, type: string, actions: string[]) => ({
  rule_id: id,
  default: false,
  enabled: true,
  actions,
  conditions: [{ kind: ConditionKind.EventMatch, key: 'type', pattern: type }],
});

const client = (...underride: object[]) => {
  const pushRules = { global: { underride } } as unknown as IPushRules;
  const mx = {
    pushRules,
    getSafeUserId: () => '@me:x',
    getUserId: () => '@me:x',
    credentials: { userId: '@me:x' },
    getRoom: () => ({ getJoinedMemberCount: () => 3 } as Room),
    supportsIntentionalMentions: () => true,
  } as unknown as MatrixClient;
  const processor = new PushProcessor(mx);
  mx.getPushActionsForEvent = (event: MatrixEvent) => processor.actionsForEvent(event);
  return mx;
};

const event = (type: string, content: object) =>
  new MatrixEvent({ type, content, sender: '@bob:x', room_id: '!r', event_id: '$1' });

const poll = event(START, { 'org.matrix.msc1767.text': 'Lunch?', [START]: {} });
const vote = event('org.matrix.msc3381.poll.response', {});

describe('notifiesByRules', () => {
  it('announces a poll as a message would be, and never a vote', () => {
    const mx = client(rule('messages', 'm.room.message', ['notify']));
    expect(notifiesByRules(mx, poll)).toBe(true);
    expect(notifiesByRules(mx, vote)).toBe(false);
  });

  it('stays quiet where messages are muted', () => {
    expect(notifiesByRules(client(rule('messages', 'm.room.message', [])), poll)).toBe(false);
  });
});
