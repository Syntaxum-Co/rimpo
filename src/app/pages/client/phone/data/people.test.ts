import { describe, expect, it } from 'vitest';
import {
  directChatEncrypted,
  findDirectRoom,
  matchesPerson,
  parseUserAddress,
  peopleSuggestions,
  recentPartners,
  sharedRoomPeople,
} from './people';

describe('parseUserAddress', () => {
  it.each([
    ['@ana:example.org', '@ana:example.org'],
    ['  @ana:example.org  ', '@ana:example.org'],
    ['https://matrix.to/#/@ana:example.org', '@ana:example.org'],
    ['https://matrix.to/#/%40ana%3Aexample.org', '@ana:example.org'],
    ['http://matrix.to/#/@ana:example.org/', '@ana:example.org'],
    ['@bob:localhost:8448', '@bob:localhost:8448'],
  ])('reads %s as %s', (text, userId) => {
    expect(parseUserAddress(text)).toBe(userId);
  });

  it.each([
    '',
    'ana',
    '@ana',
    'ana:example.org',
    '@ana example:org',
    'https://matrix.to/#/#room:example.org',
    'https://example.org/#/@ana:example.org',
  ])('does not read %j as a person', (text) => {
    expect(parseUserAddress(text)).toBeUndefined();
  });
});

describe('matchesPerson', () => {
  const ana = { userId: '@ana.souza:example.org', name: 'Ana Souza' };

  it('matches part of the name or the Matrix ID, ignoring case and accents', () => {
    expect(matchesPerson(ana, 'sou')).toBe(true);
    expect(matchesPerson(ana, 'ANA')).toBe(true);
    expect(matchesPerson({ ...ana, name: 'Ána Sóuza' }, 'souza')).toBe(true);
    expect(matchesPerson(ana, '@ana.s')).toBe(true);
    expect(matchesPerson(ana, 'example.org')).toBe(true);
  });

  it('needs every word to match', () => {
    expect(matchesPerson(ana, 'ana souza')).toBe(true);
    expect(matchesPerson(ana, 'ana lima')).toBe(false);
  });

  it('matches everyone with an empty query', () => {
    expect(matchesPerson(ana, '  ')).toBe(true);
  });
});

describe('recentPartners', () => {
  it('lists each direct-message partner once, in the rooms’ order', () => {
    const partner: Record<string, string | undefined> = {
      '!a': '@ana:s',
      '!b': '@bia:s',
      '!c': '@ana:s',
      '!d': undefined,
      '!e': '@me:s',
    };
    expect(recentPartners(['!a', '!b', '!c', '!d', '!e'], (id) => partner[id], '@me:s')).toEqual([
      '@ana:s',
      '@bia:s',
    ]);
  });
});

describe('sharedRoomPeople', () => {
  it('ranks people by how many rooms they share with you, then by first seen', () => {
    const rooms = [
      ['@me:s', '@ana:s', '@bia:s'],
      ['@me:s', '@caio:s', '@bia:s'],
      ['@me:s', '@bia:s', '@caio:s', '@dani:s'],
    ];
    expect(sharedRoomPeople(rooms, '@me:s')).toEqual(['@bia:s', '@caio:s', '@ana:s', '@dani:s']);
  });

  it('counts a person once per room', () => {
    expect(sharedRoomPeople([['@ana:s', '@ana:s'], ['@bia:s']], '@me:s')).toEqual([
      '@ana:s',
      '@bia:s',
    ]);
  });
});

describe('peopleSuggestions', () => {
  const ana = { userId: '@ana:s', name: 'Ana Souza' };
  const bia = { userId: '@bia:s', name: 'Bia Lima' };
  const caio = { userId: '@caio:s', name: 'Caio Souza' };
  const dani = { userId: '@dani:other', name: 'Dani' };

  it('shows recent partners first, then people from shared rooms, before typing', () => {
    expect(
      peopleSuggestions({ query: '', recent: [bia], shared: [ana, bia, caio], directory: [] })
    ).toEqual([
      { ...bia, source: 'recent' },
      { ...ana, source: 'shared' },
      { ...caio, source: 'shared' },
    ]);
  });

  it('filters the local people and adds directory results without duplicates', () => {
    expect(
      peopleSuggestions({
        query: 'souza',
        recent: [bia, caio],
        shared: [ana, caio],
        directory: [caio, { userId: '@eva:s', name: 'Eva Souza' }],
      })
    ).toEqual([
      { ...caio, source: 'recent' },
      { ...ana, source: 'shared' },
      { userId: '@eva:s', name: 'Eva Souza', source: 'directory' },
    ]);
  });

  it('keeps directory results the local filter would not match (the server matched them)', () => {
    expect(peopleSuggestions({ query: 'dan', recent: [], shared: [], directory: [dani] })).toEqual([
      { ...dani, source: 'directory' },
    ]);
  });

  it('puts a typed Matrix ID on top, named when it is someone known', () => {
    expect(
      peopleSuggestions({
        query: '@new:elsewhere',
        recent: [ana],
        shared: [],
        directory: [],
      })
    ).toEqual([{ userId: '@new:elsewhere', name: '@new:elsewhere', source: 'address' }]);

    expect(
      peopleSuggestions({
        query: 'https://matrix.to/#/@ana:s',
        recent: [ana],
        shared: [],
        directory: [],
      })
    ).toEqual([{ ...ana, source: 'address' }]);
  });

  it('never suggests yourself', () => {
    expect(
      peopleSuggestions({
        query: '',
        recent: [],
        shared: [{ userId: '@me:s', name: 'Me' }, ana],
        directory: [],
        ownUserId: '@me:s',
      })
    ).toEqual([{ ...ana, source: 'shared' }]);
    expect(
      peopleSuggestions({
        query: '@me:s',
        recent: [],
        shared: [],
        directory: [],
        ownUserId: '@me:s',
      })
    ).toEqual([]);
  });

  it('caps the list', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ userId: `@p${i}:s`, name: `P ${i}` }));
    expect(
      peopleSuggestions({ query: '', recent: [], shared: many, directory: [], limit: 12 })
    ).toHaveLength(12);
  });
});

describe('findDirectRoom', () => {
  const direct = { '@ana:s': ['!old', '!new', '!left'], '@bia:s': 'not a list' };
  const joined = new Set(['!old', '!new']);
  const active: Record<string, number> = { '!old': 1, '!new': 5 };

  it('picks the most recently active joined direct room with that person', () => {
    expect(
      findDirectRoom(
        direct,
        '@ana:s',
        (id) => joined.has(id),
        (id) => active[id] ?? 0
      )
    ).toBe('!new');
  });

  it('is undefined without one, or with damaged account data', () => {
    expect(
      findDirectRoom(
        direct,
        '@caio:s',
        () => true,
        () => 0
      )
    ).toBeUndefined();
    expect(
      findDirectRoom(
        direct,
        '@bia:s',
        () => true,
        () => 0
      )
    ).toBeUndefined();
    expect(
      findDirectRoom(
        undefined,
        '@ana:s',
        () => true,
        () => 0
      )
    ).toBeUndefined();
    expect(
      findDirectRoom(
        direct,
        '@ana:s',
        () => false,
        () => 0
      )
    ).toBeUndefined();
  });
});

describe('directChatEncrypted', () => {
  const agents = ['@notes:s', '@triage:s'];

  it('never encrypts a chat with an agent, which the Gateway would ignore', () => {
    expect(directChatEncrypted('@notes:s', agents, true)).toBe(false);
    expect(directChatEncrypted('@triage:s', agents, false)).toBe(false);
  });

  it('follows the switch for everyone else', () => {
    expect(directChatEncrypted('@ana:s', agents, true)).toBe(true);
    expect(directChatEncrypted('@ana:s', agents, false)).toBe(false);
    expect(directChatEncrypted('@ana:s', [], true)).toBe(true);
  });
});
