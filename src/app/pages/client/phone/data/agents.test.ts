import { describe, expect, it } from 'vitest';
import type { AgentDirectoryEntry } from '../../../../features/agents/agentManagerApi';
import { agentsForRooms } from './agents';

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
