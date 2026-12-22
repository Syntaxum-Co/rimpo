import { describe, expect, it } from 'vitest';
import type { RoomToUnread } from '../../../../../types/matrix/room';
import {
  ACTIVITY_FILTERS,
  activityItems,
  hasNewActivity,
  inviteFailureKey,
  isUnreadMention,
  mentionedRooms,
  mentionKind,
  rawPreviewInput,
  sortInvites,
  stableNotifications,
} from './activity';
import { previewParts } from './preview';

const unread: RoomToUnread = new Map([
  ['!quiet', { roomId: '!quiet', total: 3, highlight: 0, from: null }],
  ['!mention', { roomId: '!mention', total: 2, highlight: 1, from: null }],
  ['!space', { roomId: '!space', total: 1, highlight: 1, from: null }],
]) as unknown as RoomToUnread;

describe('ACTIVITY_FILTERS', () => {
  it('offers All, Mentions and Invites in that order', () => {
    expect(ACTIVITY_FILTERS.map((filter) => filter.key)).toEqual(['all', 'mentions', 'invites']);
  });
});

describe('hasNewActivity (the Activity tab dot)', () => {
  it('is on for a pending invite', () => {
    expect(hasNewActivity(['!quiet'], 1, unread)).toBe(true);
  });

  it('is on for an unread mention in a listed room', () => {
    expect(hasNewActivity(['!quiet', '!mention'], 0, unread)).toBe(true);
  });

  it('is off for plain unread messages', () => {
    expect(hasNewActivity(['!quiet'], 0, unread)).toBe(false);
  });

  it('ignores rooms that are not listed (spaces)', () => {
    expect(hasNewActivity(['!quiet'], 0, unread)).toBe(false);
    expect(mentionedRooms(['!quiet', '!mention'], unread)).toEqual(['!mention']);
  });
});

describe('isUnreadMention', () => {
  it('needs the notification unread and the room still mentioned', () => {
    expect(isUnreadMention(false, true)).toBe(true);
    expect(isUnreadMention(true, true)).toBe(false);
    // Read in the room since the server listed it: the dot is already off.
    expect(isUnreadMention(false, false)).toBe(false);
  });
});

describe('mentionKind', () => {
  it('tells thread replies, replies and plain mentions apart', () => {
    expect(
      mentionKind({
        'm.relates_to': {
          rel_type: 'm.thread',
          event_id: '$root',
          'm.in_reply_to': { event_id: '$root' },
        },
      })
    ).toEqual({ kind: 'thread', threadRootId: '$root' });
    expect(mentionKind({ 'm.relates_to': { 'm.in_reply_to': { event_id: '$x' } } })).toEqual({
      kind: 'reply',
    });
    expect(mentionKind({ body: 'hi' })).toEqual({ kind: 'mention' });
  });
});

describe('rawPreviewInput', () => {
  const own = '@me:server';
  const base = { sender: '@bob:server', content: {} };

  it('reads a text body without the reply fallback', () => {
    const input = rawPreviewInput(
      {
        ...base,
        type: 'm.room.message',
        content: { msgtype: 'm.text', body: '> <@me:server> ship it?\n\nyes, tonight' },
      },
      'Bob',
      own
    );
    expect(input).toMatchObject({ kind: 'text', body: 'yes, tonight', senderName: 'Bob' });
  });

  it('never shows an encrypted body', () => {
    const input = rawPreviewInput(
      { ...base, type: 'm.room.encrypted', content: { ciphertext: 'x' } },
      'Bob',
      own
    );
    expect(input !== 'deleted' && previewParts(input).text).toBe('Encrypted message');
  });

  it('labels media and marks deleted messages', () => {
    const image = rawPreviewInput(
      { ...base, type: 'm.room.message', content: { msgtype: 'm.image', body: 'a.png' } },
      'Bob',
      own
    );
    expect(image).toMatchObject({ kind: 'image' });
    const voice = rawPreviewInput(
      {
        ...base,
        type: 'm.room.message',
        content: {
          msgtype: 'm.audio',
          body: 'Voice message',
          'org.matrix.msc3245.voice': {},
          info: { duration: 12_400 },
        },
      },
      'Bob',
      own
    );
    expect(voice !== 'deleted' && previewParts(voice).text).toBe('Voice message (0:12)');
    expect(
      rawPreviewInput(
        { ...base, type: 'm.room.message', unsigned: { redacted_because: {} } },
        'Bob',
        own
      )
    ).toBe('deleted');
  });
});

describe('sortInvites', () => {
  it('puts the newest first and invites without a time on top', () => {
    const sorted = sortInvites([
      { roomId: '!old', inviteTs: 1 },
      { roomId: '!none' },
      { roomId: '!new', inviteTs: 5 },
    ]);
    expect(sorted.map((invite) => invite.roomId)).toEqual(['!none', '!new', '!old']);
  });
});

describe('activityItems', () => {
  const invites = ['!a', '!b'];
  const mentions = ['$1'];

  it('labels both groups on All, invites first', () => {
    expect(activityItems('all', invites, mentions)).toEqual([
      { kind: 'section', section: 'invites' },
      { kind: 'invite', roomId: '!a' },
      { kind: 'invite', roomId: '!b' },
      { kind: 'section', section: 'mentions' },
      { kind: 'mention', eventId: '$1' },
    ]);
  });

  it('drops the labels when All has only one kind', () => {
    expect(activityItems('all', [], mentions)).toEqual([{ kind: 'mention', eventId: '$1' }]);
  });

  it('keeps one kind per chip', () => {
    expect(activityItems('mentions', invites, mentions)).toEqual([
      { kind: 'mention', eventId: '$1' },
    ]);
    expect(activityItems('invites', invites, mentions)).toEqual([
      { kind: 'invite', roomId: '!a' },
      { kind: 'invite', roomId: '!b' },
    ]);
  });

  it('folds likely spam into one row after the invites, opened on demand', () => {
    const spam = { roomIds: ['!s1', '!s2'], open: false };
    expect(activityItems('invites', ['!a'], mentions, spam)).toEqual([
      { kind: 'invite', roomId: '!a' },
      { kind: 'spam', count: 2, open: false },
    ]);
    expect(activityItems('all', [], [], { ...spam, open: true })).toEqual([
      { kind: 'spam', count: 2, open: true },
      { kind: 'invite', roomId: '!s1', spam: true },
      { kind: 'invite', roomId: '!s2', spam: true },
    ]);
    // Spam counts as an invite group on All.
    expect(activityItems('all', [], mentions, spam)[0]).toEqual({
      kind: 'section',
      section: 'invites',
    });
    expect(activityItems('mentions', [], mentions, spam)).toEqual([
      { kind: 'mention', eventId: '$1' },
    ]);
  });
});

describe('stableNotifications', () => {
  const note = (id: string, read: boolean) => ({ event: { event_id: id }, read });

  it('keeps the previous array when a refresh brought nothing new', () => {
    const prev = [note('$1', false), note('$2', true)];
    expect(stableNotifications(prev, [note('$1', false), note('$2', true)])).toBe(prev);
  });

  it('reuses unchanged rows and takes changed ones', () => {
    const prev = [note('$1', false), note('$2', true)];
    const next = [note('$0', false), note('$1', true), note('$2', true)];
    const result = stableNotifications(prev, next);
    expect(result).not.toBe(prev);
    expect(result[0]).toBe(next[0]);
    expect(result[1]).toBe(next[1]);
    expect(result[2]).toBe(prev[1]);
  });
});

describe('inviteFailureKey', () => {
  it('maps server answers to plain language', () => {
    expect(inviteFailureKey({ errcode: 'M_LIMIT_EXCEEDED', httpStatus: 429 }, 'accept')).toBe(
      'Phone.activity.error_rate'
    );
    expect(inviteFailureKey({ errcode: 'M_FORBIDDEN', httpStatus: 403 }, 'accept')).toBe(
      'Phone.activity.error_forbidden'
    );
    expect(inviteFailureKey({ errcode: 'M_NOT_FOUND', httpStatus: 404 }, 'accept')).toBe(
      'Phone.activity.error_gone'
    );
    expect(inviteFailureKey({ errcode: 'M_UNKNOWN', httpStatus: 500 }, 'decline')).toBe(
      'Phone.activity.error_decline'
    );
    expect(inviteFailureKey({ errcode: 'M_UNKNOWN', httpStatus: 500 }, 'accept')).toBe(
      'Phone.activity.error_accept'
    );
  });

  it('blames the connection when the server never answered', () => {
    expect(inviteFailureKey(new TypeError('Failed to fetch'), 'accept')).toBe(
      'Phone.activity.error_network'
    );
  });
});
