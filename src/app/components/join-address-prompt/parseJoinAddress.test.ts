import { describe, expect, it } from 'vitest';
import { parseJoinAddress } from './parseJoinAddress';

describe('parseJoinAddress', () => {
  it('takes room aliases and IDs as they are', () => {
    expect(parseJoinAddress(' #release:server ')).toEqual({ roomIdOrAlias: '#release:server' });
    expect(parseJoinAddress('!abc:server')).toEqual({ roomIdOrAlias: '!abc:server' });
  });

  it('reads matrix.to room links with their via servers', () => {
    expect(parseJoinAddress('https://matrix.to/#/!abc:server?via=server')).toEqual({
      roomIdOrAlias: '!abc:server',
      viaServers: ['server'],
    });
  });

  it('reads matrix.to event links', () => {
    expect(parseJoinAddress('https://matrix.to/#/#release:server/$event')).toMatchObject({
      roomIdOrAlias: '#release:server',
      eventId: '$event',
    });
  });

  it.each(['', '   ', 'release', 'https://example.com/#/room'])('rejects %o', (input) => {
    expect(parseJoinAddress(input)).toBeUndefined();
  });
});
