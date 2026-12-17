import type { MatrixEvent } from 'matrix-js-sdk';
import type { AgentDirectoryEntry } from '../../../../features/agents/agentManagerApi';
import {
  AGENT_REPORT_EVENT,
  isRoomAgent,
  readAgentReport,
  RoomAgent,
} from '../../../../features/agents/agentEvents';
import { isProviderId, ProviderId } from '../../../../features/agents/providers';

export type PhoneAgent = AgentDirectoryEntry & { roomIdsHere: string[] };

export const agentsForRooms = (
  agents: AgentDirectoryEntry[],
  rooms: ReadonlySet<string>
): PhoneAgent[] =>
  agents
    .map((agent) => ({ ...agent, roomIdsHere: agent.roomIds.filter((id) => rooms.has(id)) }))
    .filter((agent) => agent.roomIdsHere.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

/**
 * The static `agents` config as directory entries. It knows no description or model; the
 * provider defaults as the room request does, and the Matrix ID stands in for the agent ID.
 */
export const staticDirectory = (agents: RoomAgent[] | undefined): AgentDirectoryEntry[] =>
  (Array.isArray(agents) ? agents : []).filter(isRoomAgent).map((agent) => ({
    id: agent.matrixUserId,
    name: agent.name,
    matrixUserId: agent.matrixUserId,
    description: '',
    provider: agent.provider ?? 'openrouter',
    model: '',
    roomIds: agent.roomIds.filter((id): id is string => typeof id === 'string'),
  }));

const isDirectoryEntry = (entry: AgentDirectoryEntry | undefined): entry is AgentDirectoryEntry =>
  !!entry &&
  typeof entry.id === 'string' &&
  typeof entry.name === 'string' &&
  typeof entry.matrixUserId === 'string' &&
  typeof entry.description === 'string' &&
  typeof entry.model === 'string' &&
  isProviderId(entry.provider) &&
  Array.isArray(entry.roomIds);

/**
 * Agents declared in rooms (`com.rimpo.agent`) as directory entries, one per Matrix ID with
 * every room it declared itself in.
 */
export const declaredDirectory = (
  declarations: Array<
    Pick<RoomAgent, 'matrixUserId' | 'name' | 'provider' | 'roomIds'> & {
      description?: string;
    }
  >
): AgentDirectoryEntry[] => {
  const byId = new Map<string, AgentDirectoryEntry>();
  declarations.forEach((agent) => {
    const known = byId.get(agent.matrixUserId);
    if (known) {
      known.roomIds = [...new Set([...known.roomIds, ...agent.roomIds])];
      return;
    }
    byId.set(agent.matrixUserId, {
      id: agent.matrixUserId,
      name: agent.name,
      matrixUserId: agent.matrixUserId,
      description: agent.description ?? '',
      provider: agent.provider ?? 'openrouter',
      model: '',
      roomIds: [...agent.roomIds],
    });
  });
  return [...byId.values()];
};

/** Listed agents first; a declared agent is added unless its Matrix ID is already listed. */
export const withDeclared = (listed: PhoneAgent[], declared: PhoneAgent[]): PhoneAgent[] => {
  const ids = new Set(listed.map(({ matrixUserId }) => matrixUserId));
  return [...listed, ...declared.filter(({ matrixUserId }) => !ids.has(matrixUserId))].sort(
    (a, b) => a.name.localeCompare(b.name)
  );
};

/** What the Gateway directory request gave: the agents, or a failure. */
export type DirectoryResult = { ok: true; agents: AgentDirectoryEntry[] } | { ok: false };

export type ResolvedDirectory = {
  agents: PhoneAgent[];
  source: 'gateway' | 'static';
  /** A Gateway is configured but did not answer: the list is the static config. */
  unavailable: boolean;
};

/**
 * The agents to list for a set of rooms: the Gateway's directory when it answered, else the
 * static config, flagged `unavailable` when a Gateway was configured (`result` set) but failed.
 */
export const resolveDirectory = (
  result: DirectoryResult | undefined,
  staticAgents: RoomAgent[] | undefined,
  rooms: ReadonlySet<string>
): ResolvedDirectory => {
  if (result?.ok && Array.isArray(result.agents)) {
    return {
      agents: agentsForRooms(result.agents.filter(isDirectoryEntry), rooms),
      source: 'gateway',
      unavailable: false,
    };
  }
  return {
    agents: agentsForRooms(staticDirectory(staticAgents), rooms),
    source: 'static',
    unavailable: result !== undefined,
  };
};

const matrixUserIdOf = (agent: unknown): string | undefined => {
  const id = (agent as { matrixUserId?: unknown } | null | undefined)?.matrixUserId;
  return typeof id === 'string' && id.length > 0 ? id : undefined;
};

/**
 * Every Matrix ID known to belong to an agent: the static config's `agents[].matrixUserId`
 * plus, once the Gateway answered, its directory's, in no room filter. While the directory
 * loads or after it failed, the config alone stands. Used to keep agent DMs unencrypted.
 */
export const agentMatrixIds = (
  staticAgents: unknown,
  result: DirectoryResult | undefined
): string[] => {
  const ids = new Set<string>();
  const add = (agent: unknown) => {
    const id = matrixUserIdOf(agent);
    if (id) ids.add(id);
  };
  if (Array.isArray(staticAgents)) staticAgents.forEach(add);
  if (result?.ok && Array.isArray(result.agents)) result.agents.forEach(add);
  return [...ids];
};

export type AgentActivity = {
  roomId: string;
  /** The report event. */
  eventId: string;
  /** The agent's answer the report references. */
  answerId: string;
  agentName: string;
  provider: ProviderId;
  model: string;
  ts: number;
};

/**
 * The newest completed agent reports among the given rooms' events, newest first. A report
 * counts only in a room the agent is listed for, so another workspace's bot with the same
 * account does not show up as this agent's activity.
 */
export const recentAgentReports = (
  rooms: Array<{ roomId: string; events: MatrixEvent[] }>,
  agents: RoomAgent[],
  limit = 10
): AgentActivity[] => {
  if (agents.length === 0) return [];
  const activity: AgentActivity[] = [];
  rooms.forEach(({ roomId, events }) => {
    events.forEach((event) => {
      if (event.getType() !== AGENT_REPORT_EVENT) return;
      const report = readAgentReport(event, agents);
      const eventId = event.getId();
      if (!report || !eventId || !report.agent.roomIds.includes(roomId)) return;
      activity.push({
        roomId,
        eventId,
        answerId: report.answerId,
        agentName: report.agent.name,
        provider: report.provider,
        model: report.model,
        ts: event.getTs(),
      });
    });
  });
  return activity.sort((a, b) => b.ts - a.ts).slice(0, limit);
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "now", "2 minutes ago", "yesterday", "3 days ago", then the date, in the device language. */
export const formatAgentTime = (timestamp: number, now: number, locale?: string): string => {
  const elapsed = Math.max(0, now - timestamp);
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (elapsed < MINUTE) return relative.format(0, 'second');
  if (elapsed < HOUR) return relative.format(-Math.floor(elapsed / MINUTE), 'minute');
  if (elapsed < DAY) return relative.format(-Math.floor(elapsed / HOUR), 'hour');
  if (elapsed < 7 * DAY) return relative.format(-Math.floor(elapsed / DAY), 'day');
  const date = new Date(timestamp);
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric',
  }).format(date);
};

/** "Ask in a room": the room to open with the request sheet ready, and for which agent. */
export type PendingAsk = { roomId: string; agentId: string; at: number };

const PENDING_ASK_MS = 30_000;

/**
 * The agent the room screen should open the request sheet for, if the Agents tab just asked.
 * A stale request (the room never offered the agent) is dropped rather than surprising later.
 */
export const pendingAskFor = (
  pending: PendingAsk | undefined,
  roomId: string,
  now: number
): string | undefined =>
  pending && pending.roomId === roomId && now - pending.at < PENDING_ASK_MS
    ? pending.agentId
    : undefined;
