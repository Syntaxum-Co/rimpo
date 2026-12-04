import { GatewayRequestError, ManagedAgent } from './agentManagerApi';
import type { ProviderId } from './providers';

/** The Gateway's `AgentId` rule. */
export const AGENT_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
/** IDs the Gateway refuses because the phone app uses them in its links. */
export const RESERVED_AGENT_IDS: readonly string[] = ['manage', 'new'];
export const MATRIX_ID_PATTERN = /^@[^\s:]+:[^\s/]+$/;
/** The Gateway keeps at most this many senders per room. */
export const MAX_ROOM_SENDERS = 100;
/** The Gateway gives one agent at most this many rooms. */
export const MAX_AGENT_ROOMS = 50;

export const AGENT_LIMITS = {
  name: 80,
  description: 2000,
  systemPrompt: 8000,
  model: 128,
  maxTokens: { min: 16, max: 4096 },
  dailyRequests: { min: 1, max: 1000 },
} as const;

export const NEW_AGENT: ManagedAgent = {
  id: '',
  matrix_user_id: '',
  name: '',
  description: '',
  system_prompt: '',
  model: '',
  provider: 'openrouter',
  temperature: 0.4,
  max_tokens: 512,
  daily_request_limit: 20,
  enabled: false,
  rooms: {},
};

/** Anthropic takes temperatures up to 1; the other providers up to 2. */
export const temperatureMax = (provider: ProviderId): number => (provider === 'anthropic' ? 1 : 2);

export type AgentFieldError =
  | 'required'
  | 'id_format'
  | 'id_reserved'
  | 'id_taken'
  | 'matrix_id'
  | 'range';

export type AgentField =
  | 'id'
  | 'matrix_user_id'
  | 'name'
  | 'system_prompt'
  | 'model'
  | 'temperature'
  | 'max_tokens'
  | 'daily_request_limit';

export type AgentErrors = Partial<Record<AgentField, AgentFieldError>>;

const inRange = (value: number, min: number, max: number) =>
  Number.isFinite(value) && value >= min && value <= max;

/**
 * What the Gateway would reject, field by field, so a form can say it next to the field. The
 * Gateway still validates everything again.
 */
export const validateAgent = (
  agent: ManagedAgent,
  { isNew, takenIds }: { isNew: boolean; takenIds: readonly string[] }
): AgentErrors => {
  const errors: AgentErrors = {};
  if (isNew) {
    if (!agent.id) errors.id = 'required';
    else if (!AGENT_ID_PATTERN.test(agent.id)) errors.id = 'id_format';
    else if (RESERVED_AGENT_IDS.includes(agent.id)) errors.id = 'id_reserved';
    else if (takenIds.includes(agent.id)) errors.id = 'id_taken';
  }
  if (!agent.matrix_user_id) errors.matrix_user_id = 'required';
  else if (!MATRIX_ID_PATTERN.test(agent.matrix_user_id)) errors.matrix_user_id = 'matrix_id';
  if (!agent.name.trim()) errors.name = 'required';
  if (!agent.system_prompt.trim()) errors.system_prompt = 'required';
  if (!agent.model.trim()) errors.model = 'required';
  if (!inRange(agent.temperature, 0, temperatureMax(agent.provider))) errors.temperature = 'range';
  const { maxTokens, dailyRequests } = AGENT_LIMITS;
  if (
    !Number.isInteger(agent.max_tokens) ||
    !inRange(agent.max_tokens, maxTokens.min, maxTokens.max)
  ) {
    errors.max_tokens = 'range';
  }
  if (
    !Number.isInteger(agent.daily_request_limit) ||
    !inRange(agent.daily_request_limit, dailyRequests.min, dailyRequests.max)
  ) {
    errors.daily_request_limit = 'range';
  }
  return errors;
};

const canonical = (agent: ManagedAgent): string =>
  JSON.stringify({
    ...agent,
    rooms: Object.keys(agent.rooms)
      .sort()
      .map((roomId) => [roomId, agent.rooms[roomId]]),
  });

/** Whether a draft differs from the saved agent (room order does not count). */
export const agentChanged = (saved: ManagedAgent, draft: ManagedAgent): boolean =>
  canonical(saved) !== canonical(draft);

/**
 * Switches the provider. Every room policy follows it (the Gateway requires that), and the
 * temperature is clamped to what the provider takes.
 */
export const withProvider = (agent: ManagedAgent, provider: ProviderId): ManagedAgent => {
  const rooms: ManagedAgent['rooms'] = {};
  Object.entries(agent.rooms).forEach(([roomId, policy]) => {
    rooms[roomId] = { ...policy, share_with_provider: provider };
  });
  return {
    ...agent,
    provider,
    temperature: Math.min(agent.temperature, temperatureMax(provider)),
    rooms,
  };
};

/**
 * Enables the agent in a room for `senders` (the agent's own account left out, at most
 * `MAX_ROOM_SENDERS`), or disables it with `undefined`. A room already enabled keeps its
 * policy, and no room is added past `MAX_AGENT_ROOMS`.
 */
export const withRoom = (
  agent: ManagedAgent,
  roomId: string,
  senders: string[] | undefined
): ManagedAgent => {
  const rooms = { ...agent.rooms };
  if (!senders) {
    delete rooms[roomId];
  } else if (!rooms[roomId]) {
    if (Object.keys(rooms).length >= MAX_AGENT_ROOMS) return agent;
    const allowed = senders
      .filter((sender) => sender !== agent.matrix_user_id && MATRIX_ID_PATTERN.test(sender))
      .slice(0, MAX_ROOM_SENDERS);
    if (allowed.length === 0) return agent;
    rooms[roomId] = { share_with_provider: agent.provider, allowed_senders: allowed };
  }
  return { ...agent, rooms };
};

/** A saved agent moving its rooms to another provider: the admin confirms that first. */
export const needsProviderConfirmation = (
  saved: ManagedAgent,
  draft: ManagedAgent,
  isNew: boolean
): boolean => !isNew && saved.provider !== draft.provider && Object.keys(draft.rooms).length > 0;

export type GatewayFailure = 'conflict' | 'invalid' | 'forbidden' | 'not_found' | 'unavailable';

/**
 * What kind of failure a Gateway call met, so a screen can explain it in its own words instead
 * of showing the Gateway's.
 */
export const gatewayFailure = (error: unknown): GatewayFailure => {
  if (!(error instanceof GatewayRequestError)) return 'unavailable';
  if (error.status === 409) return 'conflict';
  if (error.status === 422) return 'invalid';
  if (error.status === 401 || error.status === 403) return 'forbidden';
  if (error.status === 404) return 'not_found';
  return 'unavailable';
};
