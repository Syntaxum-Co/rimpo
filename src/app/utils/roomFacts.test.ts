import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { HistoryVisibility } from 'matrix-js-sdk';
import { inviteFacts, InviteFactsInput, joinedRoomsUnder, opensToSpace } from './roomFacts';

const room = (over: Partial<InviteFactsInput> = {}): InviteFactsInput => ({
  space: false,
  encrypted: false,
  history: HistoryVisibility.Shared,
  historyChanged: false,
  federated: true,
  homeServer: 'team.example',
  knownServers: ['team.example'],
  openRooms: 0,
  ...over,
});
const keys = (input: InviteFactsInput) => inviteFacts(input).map(({ key }) => key);

describe('inviteFacts: earlier messages', () => {
  it('says a newcomer sees them when the room always shared its history', () => {
    expect(keys(room())).toEqual(['RoomFacts.invite.history_all']);
  });

  it('only says "may" when encryption or an earlier setting can hide some', () => {
    expect(keys(room({ encrypted: true }))).toEqual(['RoomFacts.invite.history_some']);
    expect(keys(room({ historyChanged: true }))).toEqual(['RoomFacts.invite.history_some']);
  });

  it('names the moment a limited history starts', () => {
    expect(keys(room({ history: HistoryVisibility.Invited }))).toEqual([
      'RoomFacts.invite.history_invited',
    ]);
    expect(keys(room({ history: HistoryVisibility.Joined }))).toEqual([
      'RoomFacts.invite.history_joined',
    ]);
  });

  it('does not promise a limit that older messages escape', () => {
    expect(keys(room({ history: HistoryVisibility.Joined, historyChanged: true }))).toEqual([
      'RoomFacts.invite.history_limited_later',
    ]);
  });

  it('says so when no invite is needed to read', () => {
    expect(keys(room({ history: HistoryVisibility.WorldReadable }))).toEqual([
      'RoomFacts.invite.history_world',
    ]);
  });
});

describe('inviteFacts: the other person’s server', () => {
  it('says nothing for someone on a server already in the room', () => {
    expect(keys(room({ inviteeServer: 'team.example' }))).toHaveLength(1);
    expect(
      keys(room({ inviteeServer: 'client.example', knownServers: ['client.example'] }))
    ).toHaveLength(1);
  });

  it('names a new server, which will keep its own copy', () => {
    expect(inviteFacts(room({ inviteeServer: 'client.example' }))[1]).toEqual({
      key: 'RoomFacts.invite.server_room',
      params: { server: 'client.example' },
    });
  });

  it('warns when the room only takes people from one server', () => {
    expect(inviteFacts(room({ federated: false, inviteeServer: 'client.example' }))).toEqual([
      {
        key: 'RoomFacts.invite.server_refused',
        params: { server: 'team.example' },
        warning: true,
      },
    ]);
  });
});

describe('inviteFacts: spaces', () => {
  it('speaks of the rooms the space opens, not of messages', () => {
    expect(inviteFacts(room({ space: true, openRooms: 3 }))).toEqual([
      { key: 'RoomFacts.invite.space_rooms', params: { count: 3 } },
    ]);
    expect(inviteFacts(room({ space: true }))).toEqual([]);
  });
});

describe('opensToSpace', () => {
  const allow = [{ type: 'm.room_membership', room_id: '!team' }];

  it('accepts both space rules, only for the space they name', () => {
    expect(opensToSpace({ join_rule: 'restricted', allow }, '!team')).toBe(true);
    expect(opensToSpace({ join_rule: 'knock_restricted', allow }, '!team')).toBe(true);
    expect(opensToSpace({ join_rule: 'restricted', allow }, '!other')).toBe(false);
  });

  it('ignores other rules and malformed content', () => {
    expect(opensToSpace({ join_rule: 'invite', allow }, '!team')).toBe(false);
    expect(opensToSpace({ join_rule: 'restricted', allow: 'x' }, '!team')).toBe(false);
    expect(opensToSpace({ join_rule: 'restricted', allow: [null] }, '!team')).toBe(false);
    expect(opensToSpace(undefined, '!team')).toBe(false);
  });
});

describe('joinedRoomsUnder', () => {
  const children: Record<string, string[]> = {
    '!team': ['!general', '!sub', '!notjoined'],
    '!sub': ['!general', '!deep', '!team'],
  };
  const joined = new Set(['!general', '!sub', '!deep', '!team']);

  it('finds joined rooms in nested spaces once each, and survives a loop', () => {
    expect(
      joinedRoomsUnder('!team', (id) => {
        if (!joined.has(id)) return undefined;
        return { space: id in children, children: children[id] ?? [] };
      })
    ).toEqual(['!general', '!deep']);
  });
});

describe('RoomFacts copy', () => {
  type Tree = { [key: string]: string | Tree };
  const leaves = (tree: Tree, prefix = ''): string[] =>
    Object.entries(tree).flatMap(([name, value]) =>
      typeof value === 'string' ? [prefix + name] : leaves(value, `${prefix}${name}.`)
    );
  const copy = (lng: string): Tree =>
    JSON.parse(readFileSync(resolve(__dirname, `../../../public/locales/${lng}.json`), 'utf8'))
      .RoomFacts;

  it('has the same strings in English and Brazilian Portuguese', () => {
    expect(leaves(copy('pt-BR'))).toEqual(leaves(copy('en')));
  });

  it('has a string for every fact', () => {
    const known = leaves(copy('en'), 'RoomFacts.');
    const used = [
      ...Object.values(HistoryVisibility).flatMap((history) =>
        [false, true].flatMap((historyChanged) =>
          keys(room({ history, historyChanged, inviteeServer: 'client.example' }))
        )
      ),
      ...keys(room({ encrypted: true })),
      ...keys(room({ federated: false, inviteeServer: 'client.example' })),
      ...keys(room({ space: true, inviteeServer: 'client.example' })),
    ];
    expect(used.filter((key) => !known.includes(key))).toEqual([]);
    expect(known).toContain('RoomFacts.invite.space_rooms_one');
    expect(known).toContain('RoomFacts.invite.space_rooms_other');
  });
});
