import React, { ReactNode, useId, useLayoutEffect, useState } from 'react';
import { Box, Button, Icon, Input, Switch, Text, TextArea } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import type { AgentManagerConfig } from '../../../hooks/useClientConfig';
import { SequenceCard } from '../../../components/sequence-card';
import { SettingTile } from '../../../components/setting-tile';
import { FadeIn } from '../../../styles/Motion.css';
import { SettingsSelect } from '../../settings/SettingsSelect';
import { SequenceCardStyle } from '../../settings/styles.css';
import { DeviceTrust, ManagedAgent } from '../agentManagerApi';
import { ConfirmDialog } from '../ConfirmDialog';
import { AgentEncryptionStatus } from '../encryption/AgentEncryptionStatus';
import {
  AGENT_LIMITS,
  AgentField,
  deviceTrust,
  GatewayFailure,
  gatewayFailure,
  needsProviderConfirmation,
  temperatureMax,
  validateAgent,
  withEncryption,
  withProvider,
  worksInEncryptedRooms,
} from '../managedAgent';
import { PROVIDER_NAMES, ProviderId } from '../providers';
import { AgentSchedules } from '../schedules/AgentSchedules';
import { AgentWebhooks } from '../webhooks/AgentWebhooks';
import { useAgentDraft } from '../useAgentDraft';
import type { ManagedAgents } from '../useManagedAgents';
import { AgentRooms } from './AgentRooms';
import { fieldErrorText, SAVE_FAILURE_KEYS } from './copy';
import { RecentRequests } from './RecentRequests';
import * as css from './agentForm.css';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box direction="Column" gap="100">
      <Text size="L400">{title}</Text>
      {children}
    </Box>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <SequenceCard
      className={SequenceCardStyle}
      variant="SurfaceVariant"
      direction="Column"
      gap="300"
    >
      {children}
    </SequenceCard>
  );
}

type TextRowProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  helper?: string;
  error?: string;
  readOnly?: boolean;
  placeholder?: string;
  maxLength?: number;
  type?: 'text' | 'number';
  step?: number;
  /** More than one line. */
  rows?: number;
};

/** A labelled field in its own card, with its helper or its problem below. */
function TextRow({ label, onChange, helper, error, rows, step, type, ...field }: TextRowProps) {
  const id = useId();
  const shared = {
    ...field,
    id,
    variant: 'Background' as const,
    outlined: true,
    'aria-invalid': !!error,
    'aria-describedby': error || helper ? `${id}-note` : undefined,
  };
  return (
    <Card>
      <Box direction="Column" gap="100">
        <Text as="label" htmlFor={id} size="T300">
          {label}
        </Text>
        {rows ? (
          <TextArea {...shared} rows={rows} onChange={(e) => onChange(e.currentTarget.value)} />
        ) : (
          <Input
            {...shared}
            radii="300"
            type={type}
            step={step}
            onChange={(e) => onChange(e.currentTarget.value)}
          />
        )}
        {(error || helper) && (
          <span id={`${id}-note`} className={error ? css.problem : css.note}>
            {error ?? helper}
          </span>
        )}
      </Box>
    </Card>
  );
}

const numberText = (value: number): string => (Number.isFinite(value) ? String(value) : '');
const parseNumber = (text: string): number => (text.trim() ? Number(text) : NaN);

type AgentFormProps = {
  gateway: AgentManagerConfig;
  saved: ManagedAgent;
  isNew: boolean;
  managed: ManagedAgents;
  onDirty: (dirty: boolean) => void;
  onBack: () => void;
  onSaved: (agentId: string) => void;
  onGone: () => void;
};

type Question = 'provider' | 'delete';

/** One agent's settings on desktop. The Gateway validates and authorizes every save again. */
export function AgentForm({
  gateway,
  saved,
  isNew,
  managed,
  onDirty,
  onBack,
  onSaved,
  onGone,
}: AgentFormProps) {
  const { t } = useTranslation();
  const { base, draft, setDraft, dirty, reset } = useAgentDraft(saved);
  const [touched, setTouched] = useState<ReadonlySet<AgentField>>(new Set());
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failure, setFailure] = useState<GatewayFailure | 'check'>();
  const [deleteFailure, setDeleteFailure] = useState<GatewayFailure>();
  const [question, setQuestion] = useState<Question>();

  // Before the next event, which may be a click that closes the window.
  useLayoutEffect(() => onDirty(dirty), [dirty, onDirty]);

  const takenIds = (managed.agents ?? []).map(({ id }) => id);
  const errors = validateAgent(draft, { isNew, takenIds });
  const provider = PROVIDER_NAMES[draft.provider];
  const encrypted = worksInEncryptedRooms(draft);

  const edit = (change: (agent: ManagedAgent) => ManagedAgent) => {
    setDraft(change);
    setFailure(undefined);
    setDone(false);
  };
  const set = <K extends keyof ManagedAgent>(key: K, value: ManagedAgent[K]) =>
    edit((agent) => ({ ...agent, [key]: value }));
  const row = (field: AgentField) => {
    const code = errors[field];
    return {
      onBlur: () => setTouched((previous) => new Set(previous).add(field)),
      error:
        code && (attempted || touched.has(field))
          ? fieldErrorText(t, field, code, draft.provider)
          : undefined,
    };
  };

  const save = async () => {
    setBusy(true);
    setFailure(undefined);
    try {
      const result = await managed.save(draft, isNew ? undefined : base);
      reset(result);
      setAttempted(false);
      setDone(true);
      onSaved(result.id);
    } catch (error) {
      const kind = gatewayFailure(error);
      setFailure(kind);
      if (kind === 'changed') managed.reload();
    }
    setQuestion(undefined);
    setBusy(false);
  };

  const requestSave = () => {
    if (busy || !dirty) return;
    setAttempted(true);
    if (Object.keys(errors).length > 0) setFailure('check');
    else if (needsProviderConfirmation(base, draft, isNew)) setQuestion('provider');
    else save();
  };

  const remove = async () => {
    setBusy(true);
    setDeleteFailure(undefined);
    try {
      await managed.remove(saved.id, (drop) => {
        onGone();
        drop();
      });
    } catch (error) {
      const kind = gatewayFailure(error);
      if (kind === 'not_found') {
        managed.reload();
        onGone();
      } else {
        setDeleteFailure(kind);
        setBusy(false);
      }
    }
  };

  return (
    <Box className={FadeIn} direction="Column" gap="600">
      <div className={css.bar}>
        <div className={css.barRow}>
          <Button
            size="300"
            radii="300"
            variant="Secondary"
            fill="None"
            before={<Icon size="100" src={Icons.ArrowLeft} />}
            onClick={onBack}
          >
            <Text size="B300">{t('Pages.agentManager.all')}</Text>
          </Button>
          <Box grow="Yes" style={{ minWidth: 0 }}>
            <Text as="h2" size="H5" truncate>
              {draft.name.trim() || (isNew ? t('Phone.manage.new') : saved.id)}
            </Text>
          </Box>
          {done && !dirty && (
            <Text role="status" size="T300" priority="400">
              {t('Pages.agentManager.saved')}
            </Text>
          )}
          <Button size="300" radii="300" disabled={!dirty || busy} onClick={requestSave}>
            <Text size="B300">{t(busy ? 'Phone.manage.saving' : 'Phone.manage.save')}</Text>
          </Button>
        </div>
        {failure && (
          <p role="alert" className={css.alert}>
            {t(SAVE_FAILURE_KEYS[failure])}
          </p>
        )}
      </div>

      <Section title={t('Phone.manage.identity')}>
        <TextRow
          {...row('id')}
          label={t('Phone.manage.id')}
          value={draft.id}
          onChange={(value) => set('id', value.trim().toLowerCase())}
          helper={t(isNew ? 'Phone.manage.id_helper' : 'Phone.manage.id_fixed')}
          readOnly={!isNew}
          placeholder="scribe"
          maxLength={64}
        />
        <TextRow
          {...row('matrix_user_id')}
          label={t('Phone.manage.account')}
          value={draft.matrix_user_id}
          onChange={(value) => set('matrix_user_id', value.trim())}
          helper={t(isNew ? 'Phone.manage.account_helper' : 'Phone.manage.account_fixed')}
          readOnly={!isNew}
          placeholder="@agent:example.org"
          maxLength={255}
        />
        <TextRow
          {...row('name')}
          label={t('Phone.manage.name')}
          value={draft.name}
          onChange={(value) => set('name', value)}
          maxLength={AGENT_LIMITS.name}
        />
        <TextRow
          label={t('Phone.manage.description')}
          value={draft.description}
          onChange={(value) => set('description', value)}
          helper={t('Phone.manage.description_helper')}
          maxLength={AGENT_LIMITS.description}
          rows={2}
        />
      </Section>

      <Section title={t('Phone.manage.behaviour')}>
        <Card>
          <SettingTile
            title={t('Phone.manage.enabled')}
            description={t(draft.enabled ? 'Phone.manage.enabled_on' : 'Phone.manage.enabled_off')}
            after={
              <Switch
                variant="Primary"
                aria-label={t('Phone.manage.enabled')}
                value={draft.enabled}
                onChange={(on) => set('enabled', on)}
              />
            }
          />
        </Card>
        <TextRow
          {...row('system_prompt')}
          label={t('Phone.manage.prompt')}
          value={draft.system_prompt}
          onChange={(value) => set('system_prompt', value)}
          helper={t('Phone.manage.prompt_helper')}
          maxLength={AGENT_LIMITS.systemPrompt}
          rows={5}
        />
      </Section>

      <Section title={t('Phone.manage.model_section')}>
        <Card>
          <SettingTile
            title={t('Phone.manage.provider')}
            after={
              <SettingsSelect
                label={t('Phone.manage.provider')}
                value={draft.provider}
                options={(Object.keys(PROVIDER_NAMES) as ProviderId[]).map((id) => ({
                  value: id,
                  label: PROVIDER_NAMES[id],
                }))}
                onChange={(id) => edit((agent) => withProvider(agent, id))}
              />
            }
          />
        </Card>
        <TextRow
          {...row('model')}
          label={t('Phone.manage.model')}
          value={draft.model}
          onChange={(value) => set('model', value.trim())}
          helper={t('Phone.manage.model_helper', { provider })}
          maxLength={AGENT_LIMITS.model}
        />
        <TextRow
          {...row('temperature')}
          label={t('Phone.manage.temperature')}
          type="number"
          step={0.1}
          value={numberText(draft.temperature)}
          onChange={(value) => set('temperature', parseNumber(value))}
          helper={`${t('Phone.manage.temperature_helper')} ${t('Phone.manage.error_range', {
            min: 0,
            max: temperatureMax(draft.provider),
          })}`}
        />
        <TextRow
          {...row('max_tokens')}
          label={t('Phone.manage.max_tokens')}
          type="number"
          value={numberText(draft.max_tokens)}
          onChange={(value) => set('max_tokens', parseNumber(value))}
          helper={t('Phone.manage.error_range', AGENT_LIMITS.maxTokens)}
        />
        <TextRow
          {...row('daily_request_limit')}
          label={t('Phone.manage.daily_limit')}
          type="number"
          value={numberText(draft.daily_request_limit)}
          onChange={(value) => set('daily_request_limit', parseNumber(value))}
          helper={t('Phone.manage.error_range', AGENT_LIMITS.dailyRequests)}
        />
      </Section>

      <Section title={t('Pages.agentEncryption.section')}>
        <Card>
          <SettingTile
            title={t('Pages.agentEncryption.enabled')}
            description={t('Pages.agentEncryption.enabled_text', { provider })}
            after={
              <Switch
                variant="Primary"
                aria-label={t('Pages.agentEncryption.enabled')}
                value={encrypted}
                onChange={(on) => edit((agent) => withEncryption(agent, { enabled: on }))}
              />
            }
          />
        </Card>
        {encrypted && (
          <Card>
            <SettingTile
              title={t('Pages.agentEncryption.devices')}
              description={t(
                deviceTrust(draft) === 'any'
                  ? 'Pages.agentEncryption.devices_any_text'
                  : 'Pages.agentEncryption.devices_verified_text'
              )}
              after={
                <SettingsSelect<DeviceTrust>
                  label={t('Pages.agentEncryption.devices')}
                  value={deviceTrust(draft)}
                  options={[
                    { value: 'cross_signed', label: t('Pages.agentEncryption.devices_verified') },
                    { value: 'any', label: t('Pages.agentEncryption.devices_any') },
                  ]}
                  onChange={(devices) => edit((agent) => withEncryption(agent, { devices }))}
                />
              }
            />
          </Card>
        )}
        {encrypted && (
          <Card>
            {!isNew && worksInEncryptedRooms(saved) ? (
              <AgentEncryptionStatus gateway={gateway} agent={saved} />
            ) : (
              <span className={css.note}>{t('Pages.agentEncryption.save_first')}</span>
            )}
          </Card>
        )}
      </Section>

      <AgentRooms draft={draft} base={base} edit={edit} />

      {!isNew && <AgentSchedules gateway={gateway} agent={saved} />}
      {!isNew && <AgentWebhooks gateway={gateway} agent={saved} />}

      {!isNew && (
        <Section title={t('Pages.agentManager.history')}>
          <Card>
            <RecentRequests agentId={saved.id} gateway={gateway} />
          </Card>
        </Section>
      )}

      {!isNew && (
        <Section title={t('Phone.manage.danger')}>
          <Card>
            <SettingTile
              title={t('Phone.manage.delete')}
              description={t('Phone.manage.delete_confirm')}
              after={
                <Button
                  size="300"
                  radii="300"
                  variant="Critical"
                  fill="Soft"
                  aria-label={t('Phone.manage.delete')}
                  onClick={() => {
                    setDeleteFailure(undefined);
                    setQuestion('delete');
                  }}
                >
                  <Text size="B300">{t('Phone.manage.delete_action')}</Text>
                </Button>
              }
            />
          </Card>
        </Section>
      )}

      {question === 'provider' && (
        <ConfirmDialog
          title={t('Phone.manage.confirm_provider_title', { provider })}
          text={t('Phone.manage.confirm_provider', {
            count: Object.keys(draft.rooms).length,
            provider,
          })}
          action={t('Phone.manage.confirm_provider_action')}
          busyAction={t('Phone.manage.saving')}
          busy={busy}
          onConfirm={save}
          onClose={() => setQuestion(undefined)}
        />
      )}
      {question === 'delete' && (
        <ConfirmDialog
          title={t('Phone.manage.delete_title', { name: saved.name || saved.id })}
          text={t('Phone.manage.delete_confirm')}
          error={
            deleteFailure &&
            t(
              deleteFailure === 'forbidden'
                ? 'Phone.manage.delete_forbidden'
                : 'Phone.manage.delete_failed'
            )
          }
          action={t('Phone.manage.delete_action')}
          busyAction={t('Phone.manage.deleting')}
          critical
          busy={busy}
          onConfirm={remove}
          onClose={() => setQuestion(undefined)}
        />
      )}
    </Box>
  );
}
