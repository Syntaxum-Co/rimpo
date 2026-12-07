import { describe, expect, it } from 'vitest';
import { JoinRule } from 'matrix-js-sdk';
import { joinRuleOptions } from './joinRuleOptions';

describe('joinRuleOptions', () => {
  const none = { knock: false, restricted: false, knockRestricted: false, inSpace: false };

  it('always offers invite and public', () => {
    expect(joinRuleOptions(none)).toEqual([JoinRule.Invite, JoinRule.Public]);
  });

  it('offers knock where the room version supports it', () => {
    expect(joinRuleOptions({ ...none, knock: true })).toEqual([
      JoinRule.Invite,
      JoinRule.Knock,
      JoinRule.Public,
    ]);
  });

  it('offers the space-member rules only inside a space', () => {
    const all = { knock: true, restricted: true, knockRestricted: true };
    expect(joinRuleOptions({ ...all, inSpace: false })).toEqual([
      JoinRule.Invite,
      JoinRule.Knock,
      JoinRule.Public,
    ]);
    expect(joinRuleOptions({ ...all, inSpace: true })).toEqual([
      JoinRule.Invite,
      JoinRule.Knock,
      JoinRule.Restricted,
      'knock_restricted',
      JoinRule.Public,
    ]);
  });
});
