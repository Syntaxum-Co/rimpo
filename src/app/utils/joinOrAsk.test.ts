import { describe, expect, it, vi } from 'vitest';
import { MatrixClient, MatrixError } from 'matrix-js-sdk';
import { joinOrAsk } from './joinOrAsk';

const client = (error?: Error) => {
  const joinRoom = vi.fn(() => (error ? Promise.reject(error) : Promise.resolve('room')));
  const knockRoom = vi.fn(() => Promise.resolve({ room_id: '!r' }));
  return { mx: { joinRoom, knockRoom } as unknown as MatrixClient, knockRoom };
};
const forbidden = new MatrixError({ errcode: 'M_FORBIDDEN' }, 403);

describe('joinOrAsk', () => {
  it('joins when the server allows it, even where people usually ask', async () => {
    const { mx, knockRoom } = client();
    expect(await joinOrAsk(mx, '!r', { joinRule: 'knock' })).toBe('room');
    expect(knockRoom).not.toHaveBeenCalled();
  });

  it('asks when joining is refused and the room takes requests', async () => {
    const { mx, knockRoom } = client(forbidden);
    expect(await joinOrAsk(mx, '!r', { joinRule: 'knock', viaServers: ['hs'] })).toBe('asked');
    expect(knockRoom).toHaveBeenCalledWith('!r', { viaServers: ['hs'] });
  });

  it('passes on any other failure', async () => {
    await expect(joinOrAsk(client(forbidden).mx, '!r', { joinRule: 'invite' })).rejects.toBe(
      forbidden
    );
    const offline = new Error('offline');
    await expect(joinOrAsk(client(offline).mx, '!r', { joinRule: 'knock' })).rejects.toBe(offline);
  });
});
