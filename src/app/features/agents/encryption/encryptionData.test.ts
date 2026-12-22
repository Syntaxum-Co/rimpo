import { describe, expect, it } from 'vitest';
import { GatewayRequestError, ManagedAgent } from '../agentManagerApi';
import { NEW_AGENT, withEncryption, withRoom } from '../managedAgent';
import { actionProblem, groupedKey, roomNotes, stateCopy } from './encryptionData';

describe('agent encryption states', () => {
  it('offers an action only where the Gateway accepts it', () => {
    const offered = [
      'off',
      'not_configured',
      'starting',
      'ready',
      'in_use',
      'store_lost',
      'store_outdated',
      'store_unreadable',
      'device_changed',
      'cross_signing_refused',
      'no_device',
      'crypto_failed',
    ]
      .map((state) => [state, stateCopy(state).action])
      .filter(([, action]) => action);
    expect(offered).toEqual([
      ['device_changed', 'reset'],
      ['cross_signing_refused', 'identity'],
    ]);
  });

  it('reads an unknown state as a fault', () => {
    expect(stateCopy('toString')).toBe(stateCopy('something_new'));
    expect(stateCopy('something_new').tone).toBe('bad');
  });

  it('tells a refused password from a state that has moved on', () => {
    const refused = (detail: string) =>
      actionProblem('identity', new GatewayRequestError('x', 409, detail));
    expect(refused('still not ready: cross_signing_refused')).toBe(
      'Pages.agentEncryption.identity_refused'
    );
    expect(refused('the homeserver has not refused this agent’s identity')).toBe(
      'Pages.agentEncryption.out_of_date'
    );
  });

  it('groups a key in fours without losing any of it', () => {
    expect(groupedKey('abcdefghij')).toBe('abcd efgh ij');
  });
});

describe('room notes', () => {
  const room = '!a:x';
  const agent: ManagedAgent = withRoom(NEW_AGENT, room, ['@a:x']);

  it('says that an encrypted room is paused while the agent does not work in them', () => {
    expect(roomNotes(agent, room, true)).toEqual(['paused']);
    expect(roomNotes(withEncryption(agent, { enabled: true }), room, true)).toEqual([
      'encrypted',
      'people',
    ]);
    expect(roomNotes(agent, room, false)).toEqual(['people']);
    expect(roomNotes(agent, '!b:x', false)).toEqual([]);
  });
});
