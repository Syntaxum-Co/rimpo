import { EventTimelineSet, MatrixEvent, MsgType, RelationType } from 'matrix-js-sdk';
import { isProviderId, ProviderId } from './providers';
import { AGENT_UI_CAPABILITIES_KEY, agentUiCapabilities } from './agentUi';

export const AGENT_REPORT_EVENT = 'com.rimpo.agent.report';
export const MAX_AGENT_PROMPT_LENGTH = 4000;

export type RoomAgent = {
  matrixUserId: string;
  name: string;
  roomIds: string[];
  provider?: ProviderId;
  /** Reads and writes encrypted rooms itself (a declared bot); Gateway agents do not. */
  e2ee?: boolean;
  /** Computes over CSV and XLSX files it is asked about (`com.rimpo.agent.file`). */
  files?: boolean;
  /** Summarizes what someone missed and finds tasks in a transcript (`docs/catch-up.md`). */
  reads?: boolean;
};

/** Whether a configured agent entry is well formed (config.json is not trusted to be). */
export const isRoomAgent = (agent: RoomAgent | undefined): agent is RoomAgent =>
  !!agent &&
  typeof agent.matrixUserId === 'string' &&
  /^@[^\s:]+:[^\s/]+$/.test(agent.matrixUserId) &&
  typeof agent.name === 'string' &&
  agent.name.trim().length > 0 &&
  agent.name.length <= 80 &&
  (agent.provider === undefined || isProviderId(agent.provider)) &&
  Array.isArray(agent.roomIds);

export const getRoomAgents = (agents: RoomAgent[] | undefined, roomId: string): RoomAgent[] =>
  Array.isArray(agents)
    ? agents.filter((agent) => isRoomAgent(agent) && agent.roomIds.includes(roomId))
    : [];

export const buildAgentMessage = (
  matrixUserId: string,
  prompt: string,
  provider: ProviderId | undefined,
  threadRootId?: string
) => ({
  msgtype: MsgType.Text as const,
  body: `--${provider ?? 'openrouter'} ${prompt.trim()}`,
  'm.mentions': { user_ids: [matrixUserId] },
  [AGENT_UI_CAPABILITIES_KEY]: agentUiCapabilities(),
  // Called from a thread: the request, and so the agent's answer, stay in that thread.
  ...(threadRootId && {
    'm.relates_to': {
      rel_type: RelationType.Thread,
      event_id: threadRootId,
      is_falling_back: true,
      'm.in_reply_to': { event_id: threadRootId },
    },
  }),
});

export const readAgentReport = (event: MatrixEvent, agents: RoomAgent[]) => {
  if (event.isRedacted() || event.isState()) return undefined;
  const agent = agents.find(({ matrixUserId }) => matrixUserId === event.getSender());
  if (!agent) return undefined;

  const content = event.getContent();
  const relation = event.getRelation();
  if (
    content.version !== 1 ||
    content.status !== 'completed' ||
    !isProviderId(content.provider) ||
    typeof content.model !== 'string' ||
    content.model.length === 0 ||
    content.model.length > 128 ||
    typeof content.execution_id !== 'string' ||
    !/^[0-9a-f]{64}$/.test(content.execution_id) ||
    relation?.rel_type !== 'm.reference' ||
    typeof relation.event_id !== 'string' ||
    !/^\$\S{1,254}$/.test(relation.event_id)
  ) {
    return undefined;
  }
  return { agent, model: content.model, provider: content.provider, answerId: relation.event_id };
};

export type AgentReport = NonNullable<ReturnType<typeof readAgentReport>>;

/**
 * Finds the completed report that references an agent's answer, so the answer
 * itself can carry the AI badge and the provider and model line.
 */
export const findAgentReportForAnswer = (
  answer: MatrixEvent,
  timelineSet: EventTimelineSet,
  agents: RoomAgent[]
): AgentReport | undefined => {
  const answerId = answer.getId();
  const sender = answer.getSender();
  if (!answerId || !sender || answer.isRedacted()) return undefined;
  if (answer.getContent().msgtype !== MsgType.Notice) return undefined;
  if (!agents.some(({ matrixUserId }) => matrixUserId === sender)) return undefined;

  const reports = timelineSet.relations
    .getChildEventsForEvent(answerId, RelationType.Reference, AGENT_REPORT_EVENT)
    ?.getRelations();
  if (!reports) return undefined;
  return reports
    .filter((event) => event.getSender() === sender)
    .map((event) => readAgentReport(event, agents))
    .find((report) => report?.answerId === answerId);
};
