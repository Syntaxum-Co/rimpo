import { describe, expect, it } from 'vitest';
import { GatewayRequestError, ManagedAgent } from './agentManagerApi';
import {
  AgentChangedElsewhere,
  MAX_AGENT_ROOMS,
  NEW_AGENT,
  agentChanged,
  applyEdits,
  gatewayFailure,
  needsProviderConfirmation,
  temperatureMax,
  validateAgent,
  withEncryption,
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

  it('wants 1 to 100 full addresses for each room', () => {
    const people = (senders: string[]) =>
      validateAgent(
        {
          ...saved,
          rooms: { '!a:x': { share_with_provider: 'openrouter', allowed_senders: senders } },
        },
        { isNew: false, takenIds: [] }
      ).rooms;
    expect(people(['@a:x'])).toBeUndefined();
    expect(people([])).toBe('room_people');
    expect(people(['alice'])).toBe('room_people');
    expect(people(Array.from({ length: 101 }, (_, i) => `@u${i}:x`))).toBe('room_people');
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

describe('applyEdits', () => {
  // Settings this client has no form for, as a newer Gateway sends them.
  const other = {
    room_memory: true,
    delegates: ['translator', 'planner'],
    mcp: { enabled: true, approval: 'none' },
    autonomous_tools: false,
    something_new: { deep: [1, 2] },
  };
  const base = { ...saved, ...other } as ManagedAgent;

  it('keeps every setting the client does not know', () => {
    const encrypted = withEncryption(withRoom(withProvider(base, 'openai'), '!b:x', ['@b:x']), {
      enabled: true,
    });
    expect(applyEdits(base, base, { ...encrypted, name: 'New' })).toMatchObject({
      ...other,
      name: 'New',
      provider: 'openai',
      encryption: { enabled: true, devices: 'cross_signed' },
    });
  });

  it('keeps what someone else changed since, known or not', () => {
    const latest = { ...base, room_memory: false, delegates: ['planner'], enabled: true };
    expect(applyEdits(latest as ManagedAgent, base, { ...base, name: 'New' })).toEqual({
      ...latest,
      name: 'New',
    });
  });

  it('does not count a list in another order as a change', () => {
    const latest = { ...base, delegates: ['planner', 'translator'] } as ManagedAgent;
    expect(agentChanged(base, latest)).toBe(false);
  });

  it('refuses when both sides changed the same setting differently', () => {
    const latest = { ...base, name: 'Theirs' };
    expect(() => applyEdits(latest, base, { ...base, name: 'Mine' })).toThrow(
      AgentChangedElsewhere
    );
    expect(applyEdits(latest, base, { ...base, name: 'Theirs' }).name).toBe('Theirs');
  });

  it('never gives a room to a provider this person did not choose', () => {
    const latest = withProvider(base, 'deepseek');
    const draft = withRoom(base, '!b:x', ['@b:x']);
    expect(() => applyEdits(latest, base, draft)).toThrow(AgentChangedElsewhere);
    expect(applyEdits(latest, base, { ...base, name: 'New' }).provider).toBe('deepseek');
  });
});

describe('withEncryption', () => {
  it('starts with verified devices only and keeps the choice when turned off', () => {
    const on = withEncryption(saved, { enabled: true });
    expect(on.encryption).toEqual({ enabled: true, devices: 'cross_signed' });
    const any = withEncryption(on, { devices: 'any' });
    expect(withEncryption(any, { enabled: false }).encryption).toEqual({
      enabled: false,
      devices: 'any',
    });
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
    const noKeys = 'encrypted rooms are not configured on this Gateway';
    expect(gatewayFailure(new GatewayRequestError('x', 422, noKeys))).toBe('no_encryption');
    expect(gatewayFailure(new AgentChangedElsewhere())).toBe('changed');
    expect(gatewayFailure(new GatewayRequestError('x', 401))).toBe('forbidden');
    expect(gatewayFailure(new GatewayRequestError('x', 403))).toBe('forbidden');
    expect(gatewayFailure(new GatewayRequestError('x', 404))).toBe('not_found');
    expect(gatewayFailure(new GatewayRequestError('x', 502))).toBe('unavailable');
    expect(gatewayFailure(new GatewayRequestError('x', 0))).toBe('unavailable');
    expect(gatewayFailure(new TypeError('Failed to fetch'))).toBe('unavailable');
  });
});
