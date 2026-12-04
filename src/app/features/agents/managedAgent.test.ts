import { describe, expect, it } from 'vitest';
import { GatewayRequestError, ManagedAgent } from './agentManagerApi';
import {
  MAX_AGENT_ROOMS,
  NEW_AGENT,
  agentChanged,
  gatewayFailure,
  needsProviderConfirmation,
  temperatureMax,
  validateAgent,
  withProvider,
  withRoom,
} from './managedAgent';

const saved: ManagedAgent = {
  ...NEW_AGENT,
  id: 'scribe',
  matrix_user_id: '@scribe:example.org',
  name: 'Scribe',
  system_prompt: 'Take notes.',
  model: 'test/model',
  provider: 'openrouter',
  temperature: 1.5,
  rooms: {
    '!a:example.org': { share_with_provider: 'openrouter', allowed_senders: ['@alice:x.org'] },
  },
};

describe('validateAgent', () => {
  it('accepts a complete agent', () => {
    expect(validateAgent(saved, { isNew: true, takenIds: [] })).toEqual({});
  });

  it('flags each invalid field with a code', () => {
    const errors = validateAgent(
      {
        ...saved,
        id: 'Bad Id',
        matrix_user_id: 'scribe',
        name: ' ',
        system_prompt: '',
        model: '',
        max_tokens: 8,
        daily_request_limit: 5000,
      },
      { isNew: true, takenIds: [] }
    );
    expect(errors).toEqual({
      id: 'id_format',
      matrix_user_id: 'matrix_id',
      name: 'required',
      system_prompt: 'required',
      model: 'required',
      max_tokens: 'range',
      daily_request_limit: 'range',
    });
  });

  it('rejects reserved and taken IDs only for new agents', () => {
    expect(validateAgent({ ...saved, id: 'manage' }, { isNew: true, takenIds: [] }).id).toBe(
      'id_reserved'
    );
    expect(validateAgent({ ...saved, id: 'new' }, { isNew: true, takenIds: [] }).id).toBe(
      'id_reserved'
    );
    expect(validateAgent(saved, { isNew: true, takenIds: ['scribe'] }).id).toBe('id_taken');
    expect(validateAgent(saved, { isNew: false, takenIds: ['scribe'] }).id).toBeUndefined();
  });

  it('limits Anthropic temperature to 1', () => {
    const anthropic = { ...saved, provider: 'anthropic' as const };
    expect(validateAgent(anthropic, { isNew: false, takenIds: [] }).temperature).toBe('range');
  });
});

describe('agentChanged', () => {
  it('ignores room key order and reports real edits', () => {
    const reordered = { ...saved, rooms: { ...saved.rooms } };
    expect(agentChanged(saved, reordered)).toBe(false);
    expect(agentChanged(saved, { ...saved, name: 'Scribe 2' })).toBe(true);
  });
});

describe('withProvider', () => {
  it('moves every room policy to the new provider and clamps the temperature', () => {
    const next = withProvider(saved, 'anthropic');
    expect(next.provider).toBe('anthropic');
    expect(next.temperature).toBe(1);
    expect(next.rooms['!a:example.org'].share_with_provider).toBe('anthropic');
    expect(temperatureMax('anthropic')).toBe(1);
    expect(temperatureMax('openai')).toBe(2);
  });
});

describe('withRoom', () => {
  it('enables a room for the given senders, keeping existing policies', () => {
    const on = withRoom(saved, '!b:example.org', ['@bob:x.org', '@scribe:example.org']);
    expect(on.rooms['!b:example.org']).toEqual({
      share_with_provider: 'openrouter',
      allowed_senders: ['@bob:x.org'],
    });
    expect(withRoom(on, '!a:example.org', ['@zed:x.org']).rooms['!a:example.org']).toEqual(
      saved.rooms['!a:example.org']
    );
  });

  it('adds no room past the Gateway limit', () => {
    let full: ManagedAgent = { ...saved, rooms: {} };
    for (let i = 0; i < MAX_AGENT_ROOMS; i += 1) {
      full = withRoom(full, `!r${i}:example.org`, ['@bob:x.org']);
    }
    expect(Object.keys(full.rooms)).toHaveLength(MAX_AGENT_ROOMS);
    expect(withRoom(full, '!extra:example.org', ['@bob:x.org'])).toBe(full);
  });

  it('disables a room', () => {
    expect(withRoom(saved, '!a:example.org', undefined).rooms).toEqual({});
  });
});

describe('needsProviderConfirmation', () => {
  it('asks only when a saved agent with rooms changes provider', () => {
    expect(needsProviderConfirmation(saved, withProvider(saved, 'openai'), false)).toBe(true);
    expect(needsProviderConfirmation(saved, withProvider(saved, 'openai'), true)).toBe(false);
    const noRooms = { ...saved, rooms: {} };
    expect(needsProviderConfirmation(noRooms, withProvider(noRooms, 'openai'), false)).toBe(false);
  });
});

describe('gatewayFailure', () => {
  it('sorts Gateway failures into the kinds the screens explain', () => {
    expect(gatewayFailure(new GatewayRequestError('x', 409))).toBe('conflict');
    expect(gatewayFailure(new GatewayRequestError('x', 422))).toBe('invalid');
    expect(gatewayFailure(new GatewayRequestError('x', 401))).toBe('forbidden');
    expect(gatewayFailure(new GatewayRequestError('x', 403))).toBe('forbidden');
    expect(gatewayFailure(new GatewayRequestError('x', 404))).toBe('not_found');
    expect(gatewayFailure(new GatewayRequestError('x', 502))).toBe('unavailable');
    expect(gatewayFailure(new GatewayRequestError('x', 0))).toBe('unavailable');
    expect(gatewayFailure(new TypeError('Failed to fetch'))).toBe('unavailable');
  });
});
