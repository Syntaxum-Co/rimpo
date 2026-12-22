import { DeviceTrust, GatewayRequestError, ManagedAgent } from './agentManagerApi';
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
  | 'range'
  | 'room_people';

export type AgentField =
  | 'id'
  | 'matrix_user_id'
  | 'name'
  | 'system_prompt'
  | 'model'
  | 'temperature'
  | 'max_tokens'
  | 'daily_request_limit'
  | 'rooms';

export type AgentErrors = Partial<Record<AgentField, AgentFieldError>>;

const inRange = (value: number, min: number, max: number) =>
  Number.isFinite(value) && value >= min && value <= max;

/** The Gateway wants 1 to 100 full addresses for each room. */
export const validPeople = (people: string[]): boolean =>
  people.length > 0 &&
  people.length <= MAX_ROOM_SENDERS &&
  people.every((person) => MATRIX_ID_PATTERN.test(person));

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
  if (!Object.values(agent.rooms).every(({ allowed_senders: people }) => validPeople(people))) {
    errors.rooms = 'room_people';
  }
  return errors;
};

/** Text that is the same for the same settings: the order of keys and lists does not count. */
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).sort().join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
    return `{${entries
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .sort()
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
};

const same = (a: unknown, b: unknown): boolean => canonical(a) === canonical(b);

/** Whether a draft differs from the saved agent. */
export const agentChanged = (saved: ManagedAgent, draft: ManagedAgent): boolean =>
  !same(saved, draft);

/** Someone else changed the same settings since the draft was started. */
export class AgentChangedElsewhere extends Error {}

/**
 * The agent to save: what the Gateway has now, with only the settings this draft edited. A save
 * replaces the whole agent, so anything else, known to this client or not, would go back to how
 * it was when the draft was started. Throws when the same setting was changed on both sides.
 */
export const applyEdits = (
  latest: ManagedAgent,
  base: ManagedAgent,
  draft: ManagedAgent
): ManagedAgent => {
  type Key = keyof ManagedAgent;
  const keys = Array.from(new Set([...Object.keys(base), ...Object.keys(draft)])) as Key[];
  const edited = keys.filter((key) => !same(base[key], draft[key]));
  const moved = (key: Key) => !same(base[key], latest[key]);
  const agreed = (key: Key) => same(draft[key], latest[key]);
  // Settings that only make sense together: each room names the provider it was authorized for,
  // and each provider has its own limit for the temperature.
  const together: Key[][] = [
    ['provider', 'rooms'],
    ['provider', 'temperature'],
  ];
  const watched = new Set([
    ...edited,
    ...together.filter((group) => group.some((key) => edited.includes(key))).flat(),
  ]);
  if (Array.from(watched).some((key) => moved(key) && !agreed(key))) {
    throw new AgentChangedElsewhere();
  }
  return { ...latest, ...Object.fromEntries(edited.map((key) => [key, draft[key]])) };
};

export const worksInEncryptedRooms = (agent: ManagedAgent): boolean => !!agent.encryption?.enabled;

export const deviceTrust = (agent: ManagedAgent): DeviceTrust =>
  agent.encryption?.devices ?? 'cross_signed';

export const withEncryption = (
  agent: ManagedAgent,
  change: Partial<NonNullable<ManagedAgent['encryption']>>
): ManagedAgent => ({
  ...agent,
  encryption: { enabled: false, devices: 'cross_signed', ...agent.encryption, ...change },
});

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

/** Gives the agent a room, or keeps it, with exactly these people. */
export const withPeople = (
  agent: ManagedAgent,
  roomId: string,
  people: string[]
): ManagedAgent => ({
  ...agent,
  rooms: {
    ...agent.rooms,
    [roomId]: {
      ...(agent.rooms[roomId] ?? { share_with_provider: agent.provider }),
      allowed_senders: people,
    },
  },
});

/** A saved agent moving its rooms to another provider: the admin confirms that first. */
export const needsProviderConfirmation = (
  saved: ManagedAgent,
  draft: ManagedAgent,
  isNew: boolean
): boolean => !isNew && saved.provider !== draft.provider && Object.keys(draft.rooms).length > 0;

export type GatewayFailure =
  | 'conflict'
  | 'changed'
  | 'invalid'
  | 'no_encryption'
  | 'forbidden'
  | 'not_found'
  | 'unavailable';

/** The Gateway's reason (422) when it was started without a crypto key and directory. */
const NO_ENCRYPTION = 'encrypted rooms are not configured on this Gateway';

/**
 * What kind of failure a Gateway call met, so a screen can explain it in its own words instead
 * of showing the Gateway's.
 */
export const gatewayFailure = (error: unknown): GatewayFailure => {
  if (error instanceof AgentChangedElsewhere) return 'changed';
  if (!(error instanceof GatewayRequestError)) return 'unavailable';
  if (error.status === 409) return 'conflict';
  if (error.status === 422) return error.detail === NO_ENCRYPTION ? 'no_encryption' : 'invalid';
  if (error.status === 401 || error.status === 403) return 'forbidden';
  if (error.status === 404) return 'not_found';
  return 'unavailable';
};
