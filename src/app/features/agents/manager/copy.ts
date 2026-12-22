import type { TFunction } from 'i18next';
import {
  AGENT_LIMITS,
  AgentField,
  AgentFieldError,
  GatewayFailure,
  temperatureMax,
} from '../managedAgent';
import type { ProviderId } from '../providers';
import type { RoomNote } from '../encryption/encryptionData';

const FIELD_ERROR_KEYS: Record<Exclude<AgentFieldError, 'range' | 'room_people'>, string> = {
  required: 'Phone.manage.error_required',
  id_format: 'Phone.manage.error_id_format',
  id_reserved: 'Phone.manage.error_id_reserved',
  id_taken: 'Phone.manage.error_id_taken',
  matrix_id: 'Phone.manage.error_matrix_id',
};

/** Why a save failed; `check` when a field needs a look before anything is sent. */
export const SAVE_FAILURE_KEYS: Record<GatewayFailure | 'check', string> = {
  check: 'Phone.manage.save_check',
  conflict: 'Phone.manage.save_conflict',
  changed: 'Phone.manage.save_changed',
  invalid: 'Phone.manage.save_invalid',
  no_encryption: 'Pages.agentEncryption.not_configured',
  forbidden: 'Phone.manage.save_forbidden',
  not_found: 'Phone.manage.save_not_found',
  unavailable: 'Phone.manage.save_unavailable',
};

/** The problem with a field, in words. */
export const fieldErrorText = (
  t: TFunction,
  field: AgentField,
  code: AgentFieldError,
  provider: ProviderId
): string => {
  if (code === 'room_people') return t('Phone.manage.save_check');
  if (code !== 'range') return t(FIELD_ERROR_KEYS[code]);
  if (field === 'temperature') {
    return t('Phone.manage.error_range', { min: 0, max: temperatureMax(provider) });
  }
  const limits = field === 'max_tokens' ? AGENT_LIMITS.maxTokens : AGENT_LIMITS.dailyRequests;
  return t('Phone.manage.error_range', { min: limits.min, max: limits.max });
};

/** The line under a room: whether it is encrypted and how many people can call the agent. */
export const roomNoteText = (
  t: TFunction,
  notes: RoomNote[],
  people: number
): string | undefined => {
  const words: Record<RoomNote, () => string> = {
    paused: () => t('Pages.agentEncryption.room_paused'),
    encrypted: () => t('Pages.agentEncryption.room_encrypted'),
    people: () => t('Phone.manage.room_senders', { count: people }),
  };
  return notes.map((note) => words[note]()).join(' · ') || undefined;
};
