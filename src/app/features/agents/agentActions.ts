import type { MatrixEvent, Room } from 'matrix-js-sdk';
import { isProviderId, ProviderId } from './providers';
import type { RoomAgent } from './agentEvents';

/*
 * Agents outside the Gateway (version 1).
 *
 * - A bot declares itself in a room with the state event `com.rimpo.agent`, its own Matrix ID
 *   as the state key. The client trusts only self-declarations by a joined member: the
 *   homeserver already checked the power level needed to send that state.
 * - A message from a declared or listed agent may carry `com.rimpo.agent.actions`: buttons.
 * - Tapping one sends `com.rimpo.agent.action` to the room, referencing that message. In an
 *   encrypted room it is encrypted like any event. The agent decides whether the sender may
 *   act, and answers by editing its message (new state, new buttons) or replying.
 */

export const AGENT_DECLARATION_EVENT = 'com.rimpo.agent';
export const AGENT_ACTIONS_KEY = 'com.rimpo.agent.actions';
export const AGENT_ACTION_EVENT = 'com.rimpo.agent.action';

const MATRIX_ID = /^@[^\s:]+:[^\s/]+$/;
const ACTION_ID = /^[a-z0-9][a-z0-9_.-]{0,39}$/;
const MAX_ACTIONS = 5;
const MAX_LABEL = 40;
export const MAX_ACTION_VALUE = 200;

export type AgentDeclaration = RoomAgent & { description: string };

const shortText = (value: unknown, max: number): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text.length > 0 && text.length <= max ? text : undefined;
};

/**
 * The agent a `com.rimpo.agent` state event declares, or undefined. Only an account declaring
 * itself counts, and only while it is joined.
 */
export const readAgentDeclaration = (
  event: MatrixEvent,
  room: Pick<Room, 'roomId' | 'getMember'>
): AgentDeclaration | undefined => {
  const matrixUserId = event.getStateKey();
  if (
    event.getType() !== AGENT_DECLARATION_EVENT ||
    typeof matrixUserId !== 'string' ||
    !MATRIX_ID.test(matrixUserId) ||
    event.getSender() !== matrixUserId ||
    room.getMember(matrixUserId)?.membership !== 'join'
  ) {
    return undefined;
  }
  const content = event.getContent();
  const name = shortText(content.name, 80);
  if (content.version !== 1 || !name) return undefined;
  const provider: ProviderId | undefined = isProviderId(content.provider)
    ? content.provider
    : undefined;
  return {
    matrixUserId,
    name,
    roomIds: [room.roomId],
    provider,
    e2ee: content.e2ee === true,
    files: content.files === true,
    description: shortText(content.description, 300) ?? '',
  };
};

/** Every agent declared in the room's current state. */
export const declaredAgents = (room: Room): AgentDeclaration[] => {
  const events = room.currentState.getStateEvents(AGENT_DECLARATION_EVENT);
  return events.flatMap((event) => readAgentDeclaration(event, room) ?? []);
};

export type AgentActionInput = {
  type: 'date' | 'text' | 'user';
  label: string;
  placeholder?: string;
};

export type AgentActionStyle = 'primary' | 'secondary' | 'critical';

export type AgentAction = {
  id: string;
  label: string;
  style: AgentActionStyle;
  input?: AgentActionInput;
};

const STYLES: AgentActionStyle[] = ['primary', 'secondary', 'critical'];
const INPUTS: AgentActionInput['type'][] = ['date', 'text', 'user'];

const readInput = (value: unknown): AgentActionInput | undefined | null => {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null) return null;
  const input = value as Record<string, unknown>;
  const label = shortText(input.label, MAX_LABEL);
  const type = INPUTS.find((name) => name === input.type);
  if (!type || !label) return null;
  const placeholder = shortText(input.placeholder, 60);
  return placeholder ? { type, label, placeholder } : { type, label };
};

/**
 * The buttons a message offers, from its current content (the latest edit's `m.new_content`).
 * Malformed entries are dropped one by one; a malformed block gives none.
 */
export const readAgentActions = (content: Record<string, unknown> | undefined): AgentAction[] => {
  const block = content?.[AGENT_ACTIONS_KEY] as Record<string, unknown> | undefined;
  if (!block || typeof block !== 'object' || block.version !== 1) return [];
  if (!Array.isArray(block.actions)) return [];
  const seen = new Set<string>();
  const actions: AgentAction[] = [];
  block.actions.forEach((entry: unknown) => {
    if (actions.length >= MAX_ACTIONS || typeof entry !== 'object' || entry === null) return;
    const action = entry as Record<string, unknown>;
    const id = typeof action.id === 'string' && ACTION_ID.test(action.id) ? action.id : undefined;
    const label = shortText(action.label, MAX_LABEL);
    const input = readInput(action.input);
    if (!id || !label || input === null || seen.has(id)) return;
    seen.add(id);
    const style = STYLES.find((name) => name === action.style) ?? 'secondary';
    actions.push(input ? { id, label, style, input } : { id, label, style });
  });
  return actions;
};

/** The content of the event a tap sends. `value` is what the action's input asked for. */
export const buildAgentAction = (messageId: string, actionId: string, value?: string) => {
  const trimmed = value?.trim();
  return {
    version: 1,
    action: actionId,
    ...(trimmed ? { value: trimmed.slice(0, MAX_ACTION_VALUE) } : {}),
    'm.relates_to': { rel_type: 'm.reference', event_id: messageId },
  };
};

/** Whether an input value is acceptable before sending (the agent still checks it). */
export const validActionValue = (input: AgentActionInput, value: string): boolean => {
  const text = value.trim();
  if (text.length === 0 || text.length > MAX_ACTION_VALUE) return false;
  if (input.type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(text);
  if (input.type === 'user') return MATRIX_ID.test(text);
  return true;
};

/**
 * Agents of a room: those listed (Gateway or config) first, then the ones declared in the
 * room, each Matrix ID once. In an encrypted room, only agents that handle encryption.
 */
export const mergeRoomAgents = (
  listed: RoomAgent[],
  declared: RoomAgent[],
  encrypted: boolean
): RoomAgent[] => {
  const merged = [...listed];
  declared.forEach((agent) => {
    if (encrypted && !agent.e2ee) return;
    if (!merged.some(({ matrixUserId }) => matrixUserId === agent.matrixUserId)) {
      merged.push(agent);
    }
  });
  return merged;
};
