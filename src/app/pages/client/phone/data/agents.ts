import type { AgentDirectoryEntry } from '../../../../features/agents/agentManagerApi';

export const agentsForRooms = (
  agents: AgentDirectoryEntry[],
  rooms: ReadonlySet<string>
): Array<AgentDirectoryEntry & { roomIdsHere: string[] }> =>
  agents
    .map((agent) => ({ ...agent, roomIdsHere: agent.roomIds.filter((id) => rooms.has(id)) }))
    .filter((agent) => agent.roomIdsHere.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
