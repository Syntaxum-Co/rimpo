import { GatewayRequestError, ManagedAgent } from '../agentManagerApi';

/** `GET /agents/{id}/encryption`: how the agent's own device is doing. */
export type EncryptionStatus = {
  state: string;
  device_id?: string | null;
  /** The device's public signing key, for people to compare. */
  fingerprint?: string | null;
  cross_signed: boolean;
  /** New identity keys seen for people the agent already knew, by address. */
  changed_identities: Record<string, string[]>;
};

export type EncryptionAction = 'reset' | 'identity';

export type StateCopy = {
  title: string;
  text: string;
  tone: 'good' | 'quiet' | 'bad';
  /** The one thing the Gateway accepts from here in this state. */
  action?: EncryptionAction;
};

const STATES: Record<string, StateCopy> = {
  off: {
    title: 'Pages.agentEncryption.state.off',
    text: 'Pages.agentEncryption.state.off_text',
    tone: 'quiet',
  },
  not_configured: {
    title: 'Pages.agentEncryption.state.not_configured',
    text: 'Pages.agentEncryption.state.not_configured_text',
    tone: 'bad',
  },
  starting: {
    title: 'Pages.agentEncryption.state.starting',
    text: 'Pages.agentEncryption.state.starting_text',
    tone: 'quiet',
  },
  ready: {
    title: 'Pages.agentEncryption.state.ready',
    text: 'Pages.agentEncryption.state.ready_text',
    tone: 'good',
  },
  in_use: {
    title: 'Pages.agentEncryption.state.in_use',
    text: 'Pages.agentEncryption.state.in_use_text',
    tone: 'bad',
  },
  store_lost: {
    title: 'Pages.agentEncryption.state.store_lost',
    text: 'Pages.agentEncryption.state.store_lost_text',
    tone: 'bad',
  },
  store_outdated: {
    title: 'Pages.agentEncryption.state.store_outdated',
    text: 'Pages.agentEncryption.state.store_outdated_text',
    tone: 'bad',
  },
  store_unreadable: {
    title: 'Pages.agentEncryption.state.store_unreadable',
    text: 'Pages.agentEncryption.state.store_unreadable_text',
    tone: 'bad',
  },
  device_changed: {
    title: 'Pages.agentEncryption.state.device_changed',
    text: 'Pages.agentEncryption.state.device_changed_text',
    tone: 'bad',
    action: 'reset',
  },
  cross_signing_refused: {
    title: 'Pages.agentEncryption.state.cross_signing_refused',
    text: 'Pages.agentEncryption.state.cross_signing_refused_text',
    tone: 'bad',
    action: 'identity',
  },
  no_device: {
    title: 'Pages.agentEncryption.state.no_device',
    text: 'Pages.agentEncryption.state.no_device_text',
    tone: 'bad',
  },
  crypto_failed: {
    title: 'Pages.agentEncryption.state.crypto_failed',
    text: 'Pages.agentEncryption.state.crypto_failed_text',
    tone: 'bad',
  },
};

const UNKNOWN: StateCopy = {
  title: 'Pages.agentEncryption.state.unknown',
  text: 'Pages.agentEncryption.state.unknown_text',
  tone: 'bad',
};

/** What a state means and what can be done; a newer Gateway's unknown states read as a fault. */
export const stateCopy = (state: string): StateCopy =>
  Object.prototype.hasOwnProperty.call(STATES, state) ? STATES[state] : UNKNOWN;

/** A key in groups of four, to read aloud or compare. */
export const groupedKey = (key: string): string => key.match(/.{1,4}/g)?.join(' ') ?? '';

/** Why the Gateway refused an action, in the words of that action. */
export const actionProblem = (action: EncryptionAction | 'accept', error: unknown): string => {
  const { status, detail } =
    error instanceof GatewayRequestError ? error : { status: 0, detail: undefined };
  if (status === 401 || status === 403) return 'Phone.manage.save_forbidden';
  if (action === 'reset') {
    if (status === 409) return 'Pages.agentEncryption.reset_same_session';
    if (status === 422) return 'Pages.agentEncryption.reset_no_session';
  }
  if (action === 'identity') {
    if (detail === 'still not ready: cross_signing_refused') {
      return 'Pages.agentEncryption.identity_refused';
    }
    if (status === 409) return 'Pages.agentEncryption.out_of_date';
    if (status === 502) return 'Pages.agentEncryption.homeserver_down';
  }
  if (action === 'accept' && status === 409) return 'Pages.agentEncryption.out_of_date';
  return 'Phone.manage.save_unavailable';
};

/** The one line under a room in an agent's list; undefined when there is nothing to say. */
export type RoomNote = 'paused' | 'encrypted' | 'people';
export const roomNotes = (
  agent: ManagedAgent,
  roomId: string,
  encryptedRoom: boolean
): RoomNote[] => {
  if (!encryptedRoom) return agent.rooms[roomId] ? ['people'] : [];
  if (agent.rooms[roomId] && !agent.encryption?.enabled) return ['paused'];
  return agent.rooms[roomId] ? ['encrypted', 'people'] : ['encrypted'];
};
