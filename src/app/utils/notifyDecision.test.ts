import { describe, expect, it } from 'vitest';
import { mentionsUser, replyTarget, shouldNotify } from './notifyDecision';

const base = {
  pushNotify: false,
  msgtype: 'm.text',
  direct: false,
  mentionsMe: false,
  repliesToMe: false,
};

describe('shouldNotify', () => {
  it('follows the push rules', () => {
    expect(shouldNotify({ ...base, pushNotify: true })).toBe(true);
    expect(shouldNotify(base)).toBe(false);
  });

  it('lets an agent notice through in a DM, on a mention or a reply to me', () => {
    const notice = { ...base, msgtype: 'm.notice' };
    expect(shouldNotify(notice)).toBe(false);
    expect(shouldNotify({ ...notice, direct: true })).toBe(true);
    expect(shouldNotify({ ...notice, mentionsMe: true })).toBe(true);
    expect(shouldNotify({ ...notice, repliesToMe: true })).toBe(true);
  });

  it('does not let other muted text through', () => {
    expect(shouldNotify({ ...base, direct: true, mentionsMe: true })).toBe(false);
  });
});

describe('content helpers', () => {
  it('reads mentions and reply targets defensively', () => {
    expect(mentionsUser({ 'm.mentions': { user_ids: ['@me:s'] } }, '@me:s')).toBe(true);
    expect(mentionsUser({ 'm.mentions': { user_ids: 'x' } }, '@me:s')).toBe(false);
    expect(mentionsUser({}, '@me:s')).toBe(false);
    expect(replyTarget({ 'm.relates_to': { 'm.in_reply_to': { event_id: '$a' } } })).toBe('$a');
    expect(replyTarget({ 'm.relates_to': { 'm.in_reply_to': { event_id: 3 } } })).toBeUndefined();
  });
});
