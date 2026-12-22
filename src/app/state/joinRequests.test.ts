import { describe, expect, it } from 'vitest';
import type { Room } from 'matrix-js-sdk';
import { replaceRoomRequests, roomJoinRequests } from './joinRequests';

const ME = '@me:hs';

type Options = { rule?: string; membership?: string; canInvite?: boolean; reason?: unknown };
const makeRoom = ({ rule = 'knock', membership = 'join', canInvite = true, reason }: Options) =>
  ({
    roomId: '!r',
    getJoinRule: () => rule,
    getMyMembership: () => membership,
    canInvite: () => canInvite,
    getMembersWithMembership: (wanted: string) =>
      wanted === 'knock'
        ? [
            {
              userId: '@ana:hs',
              events: { member: { getContent: () => ({ reason }), getTs: () => 5 } },
            },
          ]
        : [],
  } as unknown as Room);

describe('roomJoinRequests', () => {
  it('lists who asked, with their reason', () => {
    expect(roomJoinRequests(makeRoom({ reason: ' from sales ' }), ME)).toEqual([
      { roomId: '!r', userId: '@ana:hs', reason: 'from sales', ts: 5 },
    ]);
    expect(roomJoinRequests(makeRoom({ rule: 'knock_restricted', reason: 3 }), ME)).toEqual([
      { roomId: '!r', userId: '@ana:hs', reason: undefined, ts: 5 },
    ]);
  });

  it('lists nothing this account could not answer', () => {
    expect(roomJoinRequests(makeRoom({ canInvite: false }), ME)).toEqual([]);
    expect(roomJoinRequests(makeRoom({ membership: 'leave' }), ME)).toEqual([]);
    expect(roomJoinRequests(makeRoom({ rule: 'invite' }), ME)).toEqual([]);
  });
});

describe('replaceRoomRequests', () => {
  const a = { roomId: '!a', userId: '@x:hs', ts: 1 };
  const b = { roomId: '!b', userId: '@x:hs', ts: 2 };

  it('changes one room and keeps the array when nothing changed', () => {
    const all = [a, b];
    expect(replaceRoomRequests(all, '!a', [{ ...a }])).toBe(all);
    expect(replaceRoomRequests(all, '!a', [])).toEqual([b]);
    expect(replaceRoomRequests(all, '!c', [])).toBe(all);
  });
});
