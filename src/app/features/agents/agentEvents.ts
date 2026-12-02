import { MatrixEvent, MsgType } from 'matrix-js-sdk';
import { isProviderId, ProviderId } from './providers';

export const AGENT_REPORT_EVENT = 'com.rimpo.agent.report';
export const MAX_AGENT_PROMPT_LENGTH = 4000;

export type RoomAgent = {
  matrixUserId: string;
  name: string;
  roomIds: string[];
  provider?: ProviderId;
};

export const getRoomAgents = (agents: RoomAgent[] | undefined, roomId: string): RoomAgent[] =>
  Array.isArray(agents)
    ? agents.filter(
        (agent) =>
          agent &&
          typeof agent.matrixUserId === 'string' &&
          /^@[^\s:]+:[^\s/]+$/.test(agent.matrixUserId) &&
          typeof agent.name === 'string' &&
          agent.name.trim().length > 0 &&
          agent.name.length <= 80 &&
          (agent.provider === undefined || isProviderId(agent.provider)) &&
          Array.isArray(agent.roomIds) &&
          agent.roomIds.includes(roomId)
      )
    : [];

export const buildAgentMessage = (
  matrixUserId: string,
  prompt: string,
  provider: ProviderId = 'openrouter'
) => ({
  msgtype: MsgType.Text as const,
  body: `--${provider} ${prompt.trim()}`,
  'm.mentions': { user_ids: [matrixUserId] },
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
