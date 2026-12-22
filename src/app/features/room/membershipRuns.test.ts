import { describe, expect, it } from 'vitest';
import { findMembershipRuns, summarizeMembership } from './membershipRuns';

const row = (member: boolean, extra: { shown?: boolean; divider?: boolean } = {}) => ({
  member,
  shown: true,
  divider: false,
  ...extra,
});

const change = (userId: string, before: string | undefined, after: string, senderId = userId) => ({
  userId,
  senderId,
  before,
  after,
});

describe('findMembershipRuns', () => {
  it('groups two or more membership rows in a row', () => {
    expect(findMembershipRuns([row(true), row(true), row(false), row(true)])).toEqual([[0, 1]]);
    expect(findMembershipRuns([row(false), row(true)])).toEqual([]);
  });

  it('looks past events that show nothing', () => {
    expect(findMembershipRuns([row(true), row(false, { shown: false }), row(true)])).toEqual([
      [0, 2],
    ]);
  });

  it('starts a new run at a day or new-messages divider', () => {
    expect(
      findMembershipRuns([row(true), row(true), row(true, { divider: true }), row(true)])
    ).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });
});

describe('summarizeMembership', () => {
  it('counts each person once, by where they ended up', () => {
    expect(
      summarizeMembership([
        change('@bob', undefined, 'invite', '@alice'),
        change('@carol', undefined, 'invite', '@alice'),
        change('@bob', 'invite', 'join'),
      ])
    ).toEqual([
      { outcome: 'joined', userIds: ['@bob'] },
      { outcome: 'invited', userIds: ['@carol'] },
    ]);
  });

  it('tells a visit and a return from a plain join or leave', () => {
    expect(
      summarizeMembership([
        change('@bob', undefined, 'join'),
        change('@bob', 'join', 'leave'),
        change('@carol', 'join', 'leave'),
        change('@carol', 'leave', 'join'),
      ])
    ).toEqual([
      { outcome: 'visited', userIds: ['@bob'] },
      { outcome: 'returned', userIds: ['@carol'] },
    ]);
  });

  it('keeps moderation apart from people leaving', () => {
    expect(
      summarizeMembership([
        change('@a', 'join', 'leave'),
        change('@b', 'join', 'leave', '@mod'),
        change('@c', 'join', 'ban', '@mod'),
        change('@d', 'ban', 'leave', '@mod'),
        change('@e', 'invite', 'leave'),
        change('@f', 'invite', 'leave', '@mod'),
        change('@g', undefined, 'knock'),
      ]).map(({ outcome, userIds }) => [outcome, ...userIds])
    ).toEqual([
      ['left', '@a'],
      ['removed', '@b'],
      ['banned', '@c'],
      ['unbanned', '@d'],
      ['declined', '@e'],
      ['uninvited', '@f'],
      ['asked', '@g'],
    ]);
  });

  it('removing someone who joined in the same run is still a removal', () => {
    expect(
      summarizeMembership([change('@b', undefined, 'join'), change('@b', 'join', 'leave', '@mod')])
    ).toEqual([{ outcome: 'removed', userIds: ['@b'] }]);
  });
});
