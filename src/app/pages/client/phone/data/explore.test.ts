import { describe, expect, it } from 'vitest';
import {
  directoryRows,
  directoryRoomTypes,
  exploreServers,
  parseServerName,
  DirectoryRoom,
} from './explore';

const room = (over: Partial<DirectoryRoom> & { room_id: string }): DirectoryRoom => ({
  num_joined_members: 1,
  ...over,
});

describe('directoryRows', () => {
  it('names a room by its name, then its address, and never by its ID', () => {
    const rows = directoryRows(
      [
        room({ room_id: '!a:x', name: 'General', canonical_alias: '#general:x' }),
        room({ room_id: '!b:x', canonical_alias: '#ops:x' }),
        room({ room_id: '!c:x' }),
      ],
      () => false
    );
    expect(rows.map((row) => row.name)).toEqual(['General', '#ops:x', undefined]);
    expect(rows.map((row) => row.address)).toEqual(['#general:x', '#ops:x', '!c:x']);
  });

  it('keeps the server order, drops repeats between pages and marks joined rooms', () => {
    const rows = directoryRows(
      [
        room({ room_id: '!a:x', name: 'A' }),
        room({ room_id: '!b:x', name: 'B', room_type: 'm.space' }),
        room({ room_id: '!a:x', name: 'A' }),
      ],
      (id) => id === '!b:x'
    );
    expect(rows.map(({ roomId, joined, space }) => [roomId, joined, space])).toEqual([
      ['!a:x', false, false],
      ['!b:x', true, true],
    ]);
  });
});

describe('directoryRoomTypes', () => {
  it('asks for every type, plain rooms or spaces', () => {
    expect(directoryRoomTypes('all')).toBeUndefined();
    expect(directoryRoomTypes('rooms')).toEqual([null]);
    expect(directoryRoomTypes('spaces')).toEqual(['m.space']);
  });
});

describe('exploreServers', () => {
  it('puts your server first, then the configured and opened ones, once each', () => {
    expect(exploreServers('own.org', ['b.org', 'own.org'], 'c.org')).toEqual([
      'own.org',
      'b.org',
      'c.org',
    ]);
    expect(exploreServers('own.org', undefined, 'own.org')).toEqual(['own.org']);
  });
});

describe('parseServerName', () => {
  it('accepts a host, with a port, pasted as a web address or in capitals', () => {
    expect(parseServerName(' Matrix.org ')).toBe('matrix.org');
    expect(parseServerName('https://chat.example.com/')).toBe('chat.example.com');
    expect(parseServerName('127.0.0.1:8008')).toBe('127.0.0.1:8008');
  });

  it('refuses what is not a server name', () => {
    expect(parseServerName('')).toBeUndefined();
    expect(parseServerName('two words')).toBeUndefined();
    expect(parseServerName('#room:server.org')).toBeUndefined();
    expect(parseServerName('server.org/path')).toBeUndefined();
  });
});
