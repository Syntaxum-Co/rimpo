import { describe, expect, it } from 'vitest';
import { MatrixEvent } from 'matrix-js-sdk';
import type { AgentDirectoryEntry } from '../../../../features/agents/agentManagerApi';
import type { RoomAgent } from '../../../../features/agents/agentEvents';
import {
  agentMatrixIds,
  agentsForRooms,
  declaredDirectory,
  formatAgentTime,
  pendingAskFor,
  recentAgentReports,
  resolveDirectory,
  staticDirectory,
  withDeclared,
} from './agents';

const agent = (name: string, roomIds: string[]): AgentDirectoryEntry => ({
  id: name,
  name,
  matrixUserId: `@${name}:localhost`,
  description: '',
  provider: 'openai' as AgentDirectoryEntry['provider'],
  model: 'm',
  roomIds,
});

describe('agentsForRooms', () => {
  it('keeps only rooms in the set, excludes agents with none, sorts by name', () => {
    const out = agentsForRooms(
      [agent('zed', ['!a']), agent('amy', ['!a', '!out']), agent('nobody', ['!out'])],
      new Set(['!a'])
    );
    expect(out.map((e) => e.name)).toEqual(['amy', 'zed']);
    expect(out[0].roomIdsHere).toEqual(['!a']);
  });
});

const scribe: RoomAgent = {
  matrixUserId: '@scribe:localhost',
  name: 'Scribe',
  roomIds: ['!a', '!b'],
  provider: 'anthropic',
};

describe('agentMatrixIds', () => {
  const config = [{ name: 'Helper', matrixUserId: '@helper:localhost', roomIds: [] }];

  it('is the config alone while the Gateway loads or after it failed', () => {
    expect(agentMatrixIds(config, undefined)).toEqual(['@helper:localhost']);
    expect(agentMatrixIds(config, { ok: false })).toEqual(['@helper:localhost']);
  });

  it('adds Gateway agents, in no room too, once each', () => {
    const result = {
      ok: true as const,
      agents: [agent('helper', ['!a']), agent('scout', [])],
    };
    expect(agentMatrixIds(config, result)).toEqual(['@helper:localhost', '@scout:localhost']);
  });

  it('ignores a missing config and entries without a Matrix ID', () => {
    expect(agentMatrixIds(undefined, undefined)).toEqual([]);
    expect(agentMatrixIds([null, { name: 'x' }, { matrixUserId: '' }], undefined)).toEqual([]);
    const odd = { ok: true, agents: [null, {}] } as unknown as Parameters<typeof agentMatrixIds>[1];
    expect(agentMatrixIds(config, odd)).toEqual(['@helper:localhost']);
  });
});

describe('staticDirectory', () => {
  it('maps valid config agents to entries without description or model', () => {
    expect(staticDirectory([scribe])).toEqual([
      {
        id: '@scribe:localhost',
        name: 'Scribe',
        matrixUserId: '@scribe:localhost',
        description: '',
        provider: 'anthropic',
        model: '',
        roomIds: ['!a', '!b'],
      },
    ]);
  });

  it('drops malformed entries and defaults the provider like the room request does', () => {
    const out = staticDirectory([
      { matrixUserId: 'not-an-id', name: 'Bad', roomIds: ['!a'] },
      { matrixUserId: '@x:localhost', name: '   ', roomIds: ['!a'] },
      { matrixUserId: '@y:localhost', name: 'Y', roomIds: 'nope' } as unknown as RoomAgent,
      { matrixUserId: '@ok:localhost', name: 'Ok', roomIds: ['!a'] },
    ]);
    expect(out.map((entry) => [entry.name, entry.provider])).toEqual([['Ok', 'openrouter']]);
  });

  it('accepts a missing or non-array config', () => {
    expect(staticDirectory(undefined)).toEqual([]);
    expect(staticDirectory({} as unknown as RoomAgent[])).toEqual([]);
  });
});

describe('resolveDirectory', () => {
  const rooms = new Set(['!a']);

  it('uses the static config, available, when no Gateway is configured', () => {
    const out = resolveDirectory(undefined, [scribe], rooms);
    expect(out.source).toBe('static');
    expect(out.unavailable).toBe(false);
    expect(out.agents.map((entry) => [entry.name, entry.roomIdsHere])).toEqual([
      ['Scribe', ['!a']],
    ]);
  });

  it('falls back to the static config and flags it when the Gateway failed', () => {
    const out = resolveDirectory({ ok: false }, [scribe], rooms);
    expect(out.source).toBe('static');
    expect(out.unavailable).toBe(true);
    expect(out.agents.map((entry) => entry.name)).toEqual(['Scribe']);
    expect(out.agents[0].description).toBe('');
    expect(out.agents[0].model).toBe('');
  });

  it('uses the Gateway directory, scoped to the rooms, when it answered', () => {
    const gateway = { ...agent('amy', ['!a', '!b']), description: 'Release notes' };
    const out = resolveDirectory(
      { ok: true, agents: [gateway, agent('other', ['!b'])] },
      [scribe],
      rooms
    );
    expect(out.source).toBe('gateway');
    expect(out.unavailable).toBe(false);
    expect(out.agents.map((entry) => [entry.name, entry.description, entry.roomIdsHere])).toEqual([
      ['amy', 'Release notes', ['!a']],
    ]);
  });

  it('treats a malformed Gateway answer as a failure', () => {
    const out = resolveDirectory(
      { ok: true, agents: 'nope' as unknown as AgentDirectoryEntry[] },
      [scribe],
      rooms
    );
    expect(out).toMatchObject({ source: 'static', unavailable: true });
  });
});

const EXECUTION = 'a'.repeat(64);

const report = (
  id: string,
  sender: string,
  ts: number,
  content: Record<string, unknown> = {}
): MatrixEvent =>
  new MatrixEvent({
    type: 'com.rimpo.agent.report',
    event_id: id,
    room_id: '!a',
    sender,
    origin_server_ts: ts,
    content: {
      version: 1,
      status: 'completed',
      provider: 'anthropic',
      model: 'claude',
      execution_id: EXECUTION,
      'm.relates_to': { rel_type: 'm.reference', event_id: `${id}-answer` },
      ...content,
    },
  });

const message = (id: string, sender: string, ts: number): MatrixEvent =>
  new MatrixEvent({
    type: 'm.room.message',
    event_id: id,
    room_id: '!a',
    sender,
    origin_server_ts: ts,
    content: { msgtype: 'm.notice', body: 'hi' },
  });

describe('recentAgentReports', () => {
  it('lists valid reports of known agents in their own rooms, newest first, up to the limit', () => {
    const out = recentAgentReports(
      [
        {
          roomId: '!a',
          events: [
            report('$old', '@scribe:localhost', 100),
            message('$msg', '@scribe:localhost', 150),
            report('$bad', '@scribe:localhost', 400, { status: 'failed' }),
            report('$stranger', '@mallory:localhost', 500),
          ],
        },
        { roomId: '!b', events: [report('$new', '@scribe:localhost', 300)] },
        // Scribe is not listed for !c: its reports there are not its activity here.
        { roomId: '!c', events: [report('$elsewhere', '@scribe:localhost', 600)] },
      ],
      [scribe],
      2
    );
    expect(out).toEqual([
      {
        roomId: '!b',
        eventId: '$new',
        answerId: '$new-answer',
        agentName: 'Scribe',
        provider: 'anthropic',
        model: 'claude',
        ts: 300,
      },
      {
        roomId: '!a',
        eventId: '$old',
        answerId: '$old-answer',
        agentName: 'Scribe',
        provider: 'anthropic',
        model: 'claude',
        ts: 100,
      },
    ]);
  });

  it('is empty without agents', () => {
    expect(
      recentAgentReports([{ roomId: '!a', events: [report('$r', '@scribe:localhost', 1)] }], [])
    ).toEqual([]);
  });
});

describe('formatAgentTime', () => {
  const now = new Date(2026, 11, 4, 15, 0).getTime();
  const minute = 60_000;

  it('reads as relative time in the device language', () => {
    expect(formatAgentTime(now - 10_000, now, 'en')).toBe('now');
    expect(formatAgentTime(now - 2 * minute, now, 'en')).toBe('2 minutes ago');
    expect(formatAgentTime(now - 3 * 60 * minute, now, 'en')).toBe('3 hours ago');
    expect(formatAgentTime(now - 24 * 60 * minute, now, 'en')).toBe('yesterday');
    expect(formatAgentTime(now - 2 * minute, now, 'pt-BR')).toBe('há 2 minutos');
  });

  it('falls back to the date after a week', () => {
    const old = new Date(2026, 10, 2, 9, 0).getTime();
    expect(formatAgentTime(old, now, 'en')).toBe('Nov 2');
  });
});

describe('pendingAskFor', () => {
  const pending = { roomId: '!a', agentId: '@scribe:localhost', at: 1_000 };

  it('returns the agent to ask when the room matches and the request is recent', () => {
    expect(pendingAskFor(pending, '!a', 2_000)).toBe('@scribe:localhost');
  });

  it('ignores other rooms, stale requests and nothing pending', () => {
    expect(pendingAskFor(pending, '!b', 2_000)).toBeUndefined();
    expect(pendingAskFor(pending, '!a', 1_000 + 60_000)).toBeUndefined();
    expect(pendingAskFor(undefined, '!a', 2_000)).toBeUndefined();
  });
});

describe('declaredDirectory and withDeclared', () => {
  it('joins the rooms of one declared account and keeps listed agents first', () => {
    const declared = declaredDirectory([
      { matrixUserId: '@bot:x', name: 'Triage', roomIds: ['!a'], description: 'Casos' },
      { matrixUserId: '@bot:x', name: 'Triage', roomIds: ['!b'] },
    ]);
    expect(declared).toEqual([
      {
        id: '@bot:x',
        name: 'Triage',
        matrixUserId: '@bot:x',
        description: 'Casos',
        provider: 'openrouter',
        model: '',
        roomIds: ['!a', '!b'],
      },
    ]);
    const listed = agentsForRooms([agent('bot', ['!a'])], new Set(['!a']));
    const here = agentsForRooms(declared, new Set(['!a']));
    // `agent('bot')` is @bot:localhost, another account: both are listed, by name.
    expect(withDeclared(listed, here).map(({ name }) => name)).toEqual(['bot', 'Triage']);
    expect(withDeclared(here, here)).toHaveLength(1);
  });
});
