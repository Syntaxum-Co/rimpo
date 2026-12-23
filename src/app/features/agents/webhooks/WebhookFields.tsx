import React, { useId, useState } from 'react';
import { Box, Input, Text, TextArea } from 'folds';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import {
  MultilineField,
  PickerSheet,
  TextField,
  ValueRow,
} from '../../../pages/client/phone/chrome';
import { useRoomLabel } from '../../../pages/client/phone/hooks/useRoomLabel';
import { sheetText } from '../../../pages/client/phone/chrome/forms.css';
import { SettingsSelect } from '../../settings/SettingsSelect';
import type { ManagedAgent } from '../agentManagerApi';
import { PROVIDER_NAMES } from '../providers';
import { useRoomCandidates } from '../useRoomCandidates';
import { DOES, DOES_ORDER, NewWebhook, WebhookDoes, WEBHOOK_LIMITS } from './webhookData';
import * as css from './Webhooks.css';

type FieldsProps = {
  agent: ManagedAgent;
  draft: NewWebhook;
  onChange: (draft: NewWebhook) => void;
  phone?: boolean;
};

/** What to decide about a new webhook. */
export function WebhookFields({ agent, draft, onChange, phone }: FieldsProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const label = useRoomLabel();
  const id = useId();
  const [picker, setPicker] = useState<'does' | 'room'>();
  const starts = draft.does !== 'post';
  // Where the agent is. To start it there, it also has to be allowed to answer.
  const roomsFor = (does: WebhookDoes, candidates: string[]) =>
    candidates.filter(
      (roomId) =>
        !mx.getRoom(roomId)?.hasEncryptionStateEvent() && (does === 'post' || agent.rooms[roomId])
    );
  const candidates = useRoomCandidates(agent, agent);
  const rooms = roomsFor(draft.does, candidates);

  const set = (change: Partial<NewWebhook>) => onChange({ ...draft, ...change });
  const setDoes = (does: WebhookDoes) =>
    set({
      does,
      room_id: roomsFor(does, candidates).includes(draft.room_id) ? draft.room_id : '',
    });
  const noRooms = t(starts ? 'Webhooks.no_rooms_start' : 'Webhooks.no_rooms');
  const instructionsHelper = t('Webhooks.instructions_helper', {
    provider: PROVIDER_NAMES[agent.provider],
  });
  const roomOptions = rooms.map((roomId) => ({ value: roomId, label: label(roomId) }));

  if (phone) {
    return (
      <>
        <TextField
          label={t('Webhooks.name')}
          value={draft.name}
          onChange={(name) => set({ name })}
          helper={t('Webhooks.name_helper')}
          placeholder={t('Webhooks.name_example')}
          maxLength={WEBHOOK_LIMITS.name}
        />
        <ValueRow
          title={t('Webhooks.does.label')}
          value={t(DOES[draft.does].label)}
          onClick={() => setPicker('does')}
        />
        {rooms.length > 0 ? (
          <ValueRow
            title={t('Webhooks.room')}
            value={draft.room_id ? label(draft.room_id) : t('Webhooks.room_choose')}
            onClick={() => setPicker('room')}
          />
        ) : (
          <p className={sheetText}>{noRooms}</p>
        )}
        {starts && (
          <MultilineField
            label={t('Webhooks.instructions')}
            value={draft.instructions}
            onChange={(instructions) => set({ instructions })}
            helper={instructionsHelper}
            placeholder={t('Webhooks.instructions_example')}
            maxLength={WEBHOOK_LIMITS.instructions}
          />
        )}
        <PickerSheet<WebhookDoes>
          open={picker === 'does'}
          title={t('Webhooks.does.label')}
          options={DOES_ORDER.map((does) => ({
            value: does,
            label: t(DOES[does].label),
            description: t(DOES[does].text),
          }))}
          selected={draft.does}
          onSelect={(does) => {
            setDoes(does);
            setPicker(undefined);
          }}
          onClose={() => setPicker(undefined)}
        />
        <PickerSheet
          open={picker === 'room'}
          title={t('Webhooks.room')}
          options={roomOptions}
          selected={draft.room_id}
          onSelect={(roomId) => {
            set({ room_id: roomId });
            setPicker(undefined);
          }}
          onClose={() => setPicker(undefined)}
        />
      </>
    );
  }

  return (
    <>
      <Box direction="Column" gap="100">
        <Text as="label" htmlFor={`${id}-name`} size="L400">
          {t('Webhooks.name')}
        </Text>
        <Input
          id={`${id}-name`}
          variant="Background"
          outlined
          radii="300"
          value={draft.name}
          placeholder={t('Webhooks.name_example')}
          maxLength={WEBHOOK_LIMITS.name}
          aria-describedby={`${id}-name-note`}
          onChange={(event) => set({ name: event.currentTarget.value })}
        />
        <span id={`${id}-name-note`} className={css.quiet}>
          {t('Webhooks.name_helper')}
        </span>
      </Box>
      <Box className={css.wideSelect} direction="Column" gap="100">
        <Text size="L400">{t('Webhooks.does.label')}</Text>
        <SettingsSelect<WebhookDoes>
          label={t('Webhooks.does.label')}
          value={draft.does}
          options={DOES_ORDER.map((does) => ({ value: does, label: t(DOES[does].label) }))}
          onChange={setDoes}
        />
        <span className={css.quiet}>{t(DOES[draft.does].text)}</span>
      </Box>
      <Box className={css.wideSelect} direction="Column" gap="100">
        <Text size="L400">{t('Webhooks.room')}</Text>
        {rooms.length > 0 ? (
          <SettingsSelect
            label={t('Webhooks.room')}
            value={draft.room_id || t('Webhooks.room_choose')}
            options={roomOptions}
            onChange={(roomId) => set({ room_id: roomId })}
          />
        ) : (
          <p className={css.text}>{noRooms}</p>
        )}
      </Box>
      {starts && (
        <Box direction="Column" gap="100">
          <Text as="label" htmlFor={`${id}-instructions`} size="L400">
            {t('Webhooks.instructions')}
          </Text>
          <TextArea
            id={`${id}-instructions`}
            variant="Background"
            outlined
            rows={3}
            value={draft.instructions}
            placeholder={t('Webhooks.instructions_example')}
            maxLength={WEBHOOK_LIMITS.instructions}
            aria-describedby={`${id}-instructions-note`}
            onChange={(event) => set({ instructions: event.currentTarget.value })}
          />
          <span id={`${id}-instructions-note`} className={css.quiet}>
            {instructionsHelper}
          </span>
        </Box>
      )}
    </>
  );
}
