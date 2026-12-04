import { describe, expect, it } from 'vitest';
import { MatrixError } from 'matrix-js-sdk';
import { CreateRoomAccess } from '../../../../components/create-room/types';
import {
  createAccessChoices,
  createRequest,
  failureKey,
  inviteSuggestions,
  joinRuleChoices,
  lobbyRows,
} from './native';

const form = {
  name: ' Launch ',
  topic: '  ',
  access: CreateRoomAccess.Private,
  encryption: true,
  address: 'launch room',
};

describe('createAccessChoices', () => {
  it('offers space members only inside a space', () => {
    expect(createAccessChoices(false)).toEqual([CreateRoomAccess.Private, CreateRoomAccess.Public]);
    expect(createAccessChoices(true)).toEqual([
      CreateRoomAccess.Private,
      CreateRoomAccess.Restricted,
      CreateRoomAccess.Public,
    ]);
  });
});

describe('createRequest', () => {
  it('needs a name', () => {
    expect(createRequest({ ...form, name: '   ' })).toBeUndefined();
  });

  it('trims the name and drops an empty topic', () => {
    expect(createRequest(form)).toEqual({
      name: 'Launch',
      topic: undefined,
      access: CreateRoomAccess.Private,
      encryption: true,
      aliasLocalPart: undefined,
    });
  });

  it('never encrypts a public room, and only a public room gets an address', () => {
    expect(createRequest({ ...form, access: CreateRoomAccess.Public })).toMatchObject({
      encryption: false,
      aliasLocalPart: 'launch-room',
    });
    expect(createRequest({ ...form, access: CreateRoomAccess.Public, address: ' ' })).toMatchObject(
      { aliasLocalPart: undefined }
    );
  });
});

describe('joinRuleChoices', () => {
  it('offers knock and space members only where the room allows them', () => {
    expect(joinRuleChoices({ knock: false, restricted: false, inSpace: true })).toEqual([
      'invite',
      'public',
    ]);
    expect(joinRuleChoices({ knock: true, restricted: true, inSpace: false })).toEqual([
      'invite',
      'knock',
      'public',
    ]);
    expect(joinRuleChoices({ knock: true, restricted: true, inSpace: true })).toEqual([
      'invite',
      'knock',
      'restricted',
      'public',
    ]);
  });
});

describe('failureKey', () => {
  const matrixError = (errcode: string, httpStatus: number) =>
    new MatrixError({ errcode, error: 'x' }, httpStatus);

  it('names rate limits, permissions, missing rooms and taken addresses', () => {
    expect(failureKey(matrixError('M_LIMIT_EXCEEDED', 429))).toBe('Phone.errors.rate');
    expect(failureKey(matrixError('M_FORBIDDEN', 403))).toBe('Phone.errors.forbidden');
    expect(failureKey(matrixError('M_NOT_FOUND', 404))).toBe('Phone.errors.not_found');
    expect(failureKey(matrixError('M_ROOM_IN_USE', 400))).toBe('Phone.errors.in_use');
    expect(failureKey(matrixError('M_UNKNOWN', 500))).toBe('Phone.errors.generic');
  });

  it('tells a lost connection from anything else', () => {
    expect(failureKey(new TypeError('Failed to fetch'))).toBe('Phone.errors.network');
    expect(failureKey(new Error('boom'))).toBe('Phone.errors.generic');
  });
});

describe('lobbyRows', () => {
  const child = (id: string, name?: string, type?: string) => ({
    room_id: id,
    name,
    num_joined_members: 3,
    room_type: type,
  });

  it('lists subspaces first, then rooms, each by name, without the space itself', () => {
    const rows = lobbyRows(
      '!space',
      [
        child('!space', 'Space', 'm.space'),
        child('!b', 'beta'),
        child('!sub', 'Zeta team', 'm.space'),
        child('!a', 'alpha'),
      ],
      (id) => id === '!b'
    );
    expect(rows.map((row) => [row.roomId, row.space, row.joined])).toEqual([
      ['!sub', true, false],
      ['!a', false, false],
      ['!b', false, true],
    ]);
  });

  it('names a room by its alias or ID when it has no name', () => {
    const rows = lobbyRows(
      '!space',
      [{ ...child('!x'), canonical_alias: '#x:hs' }, child('!y')],
      () => false
    );
    expect(rows.map((row) => row.name).sort()).toEqual(['!y', '#x:hs'].sort());
  });
});

describe('inviteSuggestions', () => {
  const people = [
    '@ana:hs',
    '@bob:hs',
    '@bea:other',
    '@carla:hs',
    '@b1:hs',
    '@b2:hs',
    '@b3:hs',
    '@b4:hs',
  ];

  it('matches IDs holding the typed text, without the @ and in any case', () => {
    expect(inviteSuggestions(people, '@AN', () => false)).toEqual(['@ana:hs']);
    expect(inviteSuggestions(people, 'other', () => false)).toEqual(['@bea:other']);
  });

  it('leaves out members and caps the list', () => {
    const found = inviteSuggestions(people, 'b', (id) => id === '@bob:hs');
    expect(found).not.toContain('@bob:hs');
    expect(found).toHaveLength(5);
  });

  it('offers nothing for an empty field or a finished ID', () => {
    expect(inviteSuggestions(people, '  ', () => false)).toEqual([]);
    expect(inviteSuggestions(people, '@carla:hs', () => false)).toEqual([]);
  });
});
