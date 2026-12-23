import React, { useCallback, useMemo, useRef, useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../../icons';
import { useMatrixClient } from '../../../../../hooks/useMatrixClient';
import { AgentManagerConfig, useClientConfig } from '../../../../../hooks/useClientConfig';
import {
  agentManagerAvailable,
  DeviceTrust,
  ManagedAgent,
} from '../../../../../features/agents/agentManagerApi';
import {
  AGENT_LIMITS,
  MAX_AGENT_ROOMS,
  AgentField,
  deviceTrust,
  GatewayFailure,
  gatewayFailure,
  NEW_AGENT,
  needsProviderConfirmation,
  temperatureMax,
  validateAgent,
  withEncryption,
  withProvider,
  withRoom,
  worksInEncryptedRooms,
} from '../../../../../features/agents/managedAgent';
import { AgentEncryptionStatus } from '../../../../../features/agents/encryption/AgentEncryptionStatus';
import { roomNotes } from '../../../../../features/agents/encryption/encryptionData';
import {
  fieldErrorText,
  roomNoteText,
  SAVE_FAILURE_KEYS,
} from '../../../../../features/agents/manager/copy';
import { useAgentDraft } from '../../../../../features/agents/useAgentDraft';
import { useRoomCandidates } from '../../../../../features/agents/useRoomCandidates';
import { ManagedAgents, useManagedAgents } from '../../../../../features/agents/useManagedAgents';
import { PROVIDER_NAMES, ProviderId } from '../../../../../features/agents/providers';
import { AgentSchedules } from '../../../../../features/agents/schedules/AgentSchedules';
import { AgentWebhooks } from '../../../../../features/agents/webhooks/AgentWebhooks';
import { getAgentsManagePath } from '../../../../pathUtils';
import {
  afterLayersClose,
  BackLayer,
  ConfirmSheet,
  EmptyState,
  FormScreen,
  ListRow,
  MultilineField,
  PickerSheet,
  Section,
  SliderField,
  SwitchRow,
  TextEditSheet,
  TextField,
  ValueRow,
} from '../../chrome';
import { usePhoneBack } from '../../hooks/usePhoneBack';
import { RoomRowAvatar } from '../../chrome/RoomRowAvatar';
import { useRoomLabel } from '../../hooks/useRoomLabel';
import * as listCss from '../../conversations/conversations.css';
import * as css from '../../chrome/forms.css';

type Sheet =
  | 'provider'
  | 'devices'
  | 'model'
  | 'max_tokens'
  | 'daily_request_limit'
  | 'confirm_provider'
  | 'delete';

type EditSheet = Extract<Sheet, 'model' | 'max_tokens' | 'daily_request_limit'>;

// Save is pressed from anywhere in the form, and its problem shows at the top.
const showAlert = (alert: HTMLElement | null) => alert?.scrollIntoView({ block: 'center' });

// Long enough for back's popstate and the screen under it to render.
const LEAVE_SETTLE_MS = 250;

const numberText = (value: number): string => (Number.isFinite(value) ? String(value) : '');
const parseNumber = (text: string): number => (text.trim() ? Number(text.trim()) : NaN);

type FormProps = {
  gateway: AgentManagerConfig;
  saved: ManagedAgent;
  isNew: boolean;
  managed: ManagedAgents;
  back: () => void;
};

function AgentForm({ gateway, saved, isNew, managed, back }: FormProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const roomLabel = useRoomLabel();
  const { base, draft, setDraft, dirty } = useAgentDraft(saved);
  const [touched, setTouched] = useState<ReadonlySet<AgentField>>(new Set());
  const [attempted, setAttempted] = useState(false);
  const [sheet, setSheet] = useState<Sheet>();
  const [discardOpen, setDiscardOpen] = useState(false);
  // Off while the discard sheet's own entry is leaving history, so the guard's entry is not
  // pushed in the same tick.
  const [armed, setArmed] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<GatewayFailure | 'check'>();
  const [deleteFailure, setDeleteFailure] = useState<GatewayFailure>();
  const candidates = useRoomCandidates(draft, base);

  const takenIds = useMemo(() => (managed.agents ?? []).map(({ id }) => id), [managed.agents]);
  const errors = validateAgent(draft, { isNew, takenIds });
  const provider = PROVIDER_NAMES[draft.provider];
  const encrypted = worksInEncryptedRooms(draft);

  const set = <K extends keyof ManagedAgent>(key: K, value: ManagedAgent[K]) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setFailure(undefined);
  };
  const touch = (field: AgentField) => setTouched((previous) => new Set(previous).add(field));
  const closeSheet = useCallback(() => setSheet(undefined), []);

  const fieldError = (field: AgentField): string | undefined => {
    const code = errors[field];
    return code && (attempted || touched.has(field))
      ? fieldErrorText(t, field, code, draft.provider)
      : undefined;
  };

  // Leaves the editor once every open layer (sheets, the guard) has gone back over its entry.
  const leave = (then?: () => void) => {
    setLeaving(true);
    setSheet(undefined);
    setDiscardOpen(false);
    afterLayersClose(() => {
      back();
      // Let the route change land before `then` touches what this screen shows.
      if (then) window.setTimeout(then, LEAVE_SETTLE_MS);
    });
  };

  // Back with unsaved changes asks first: the app bar's arrow here, the back gesture through
  // the guard layer below.
  const requestBack = () => {
    if (!dirty || leaving) {
      back();
      return;
    }
    setArmed(false);
    setDiscardOpen(true);
  };
  const keepEditing = () => {
    setArmed(false);
    setDiscardOpen(false);
    afterLayersClose(() => setArmed(true));
  };

  const save = async () => {
    setBusy(true);
    setFailure(undefined);
    try {
      await managed.save(draft, isNew ? undefined : base);
      leave();
    } catch (error) {
      const kind = gatewayFailure(error);
      setSheet(undefined);
      setFailure(kind);
      if (kind === 'changed') managed.reload();
    } finally {
      setBusy(false);
    }
  };

  const requestSave = () => {
    if (busy) return;
    setAttempted(true);
    if (Object.keys(errors).length > 0) {
      setFailure('check');
      return;
    }
    if (needsProviderConfirmation(base, draft, isNew)) {
      setSheet('confirm_provider');
      return;
    }
    save();
  };

  const remove = async () => {
    setBusy(true);
    setDeleteFailure(undefined);
    try {
      // Back first, then out of the list, so "not found" never flashes here.
      await managed.remove(saved.id, (drop) => leave(drop));
    } catch (error) {
      const kind = gatewayFailure(error);
      if (kind === 'not_found') {
        leave(managed.reload);
      } else {
        setDeleteFailure(kind);
      }
    } finally {
      setBusy(false);
    }
  };

  // The latest tap per room wins: a room turned on and quickly off again ends off, whenever
  // its members finish loading.
  const roomTaps = useRef(new Map<string, number>());
  const [pendingRooms, setPendingRooms] = useState<ReadonlySet<string>>(new Set());
  const [roomLimit, setRoomLimit] = useState(false);
  const setPending = (roomId: string, pending: boolean) =>
    setPendingRooms((previous) => {
      const next = new Set(previous);
      if (pending) next.add(roomId);
      else next.delete(roomId);
      return next;
    });

  const toggleRoom = async (roomId: string, on: boolean) => {
    const tap = (roomTaps.current.get(roomId) ?? 0) + 1;
    roomTaps.current.set(roomId, tap);
    setFailure(undefined);
    if (!on) {
      setPending(roomId, false);
      setRoomLimit(false);
      setDraft((previous) => withRoom(previous, roomId, undefined));
      return;
    }
    if (Object.keys(draft.rooms).length + pendingRooms.size >= MAX_AGENT_ROOMS) {
      setRoomLimit(true);
      return;
    }
    setPending(roomId, true);
    // Everyone in the room may call the agent; the room's members may still be loading.
    const room = mx.getRoom(roomId);
    await room?.loadMembersIfNeeded().catch(() => undefined);
    if (roomTaps.current.get(roomId) !== tap) return;
    const members = room?.getJoinedMembers().map(({ userId }) => userId) ?? [];
    setDraft((previous) => withRoom(previous, roomId, members));
    setPending(roomId, false);
  };

  const editSheet = (key: EditSheet) => {
    if (key === 'model') {
      return {
        title: t('Phone.manage.model'),
        initial: draft.model,
        helper: t('Phone.manage.model_helper', { provider }),
        apply: (text: string) => set('model', text.trim()),
      };
    }
    const limits = key === 'max_tokens' ? AGENT_LIMITS.maxTokens : AGENT_LIMITS.dailyRequests;
    return {
      title: t(key === 'max_tokens' ? 'Phone.manage.max_tokens' : 'Phone.manage.daily_limit'),
      initial: numberText(draft[key]),
      helper: t('Phone.manage.error_range', { min: limits.min, max: limits.max }),
      numeric: true,
      apply: (text: string) => set(key, parseNumber(text)),
    };
  };
  const editing: EditSheet | undefined =
    sheet === 'model' || sheet === 'max_tokens' || sheet === 'daily_request_limit'
      ? sheet
      : undefined;
  const [lastEdit, setLastEdit] = useState<EditSheet>('model');
  if (editing && editing !== lastEdit) setLastEdit(editing);
  const edit = editSheet(editing ?? lastEdit);

  const title = isNew ? draft.name.trim() || t('Phone.manage.new') : draft.name.trim() || saved.id;
  const enabledRooms = Object.keys(draft.rooms).length;

  return (
    <FormScreen
      title={title}
      onBack={requestBack}
      actions={
        <button
          type="button"
          className={css.saveAction}
          disabled={!dirty || busy}
          onClick={requestSave}
        >
          {busy && !sheet ? t('Phone.manage.saving') : t('Phone.manage.save')}
        </button>
      }
    >
      <BackLayer
        open={dirty && armed && !discardOpen && !leaving}
        onClose={() => setDiscardOpen(true)}
      />
      {failure && (
        <p ref={showAlert} role="alert" className={css.alert}>
          {t(SAVE_FAILURE_KEYS[failure])}
        </p>
      )}

      <Section title={t('Phone.manage.identity')}>
        <TextField
          label={t('Phone.manage.id')}
          value={draft.id}
          onChange={(value) => set('id', value.trim().toLowerCase())}
          onBlur={() => touch('id')}
          readOnly={!isNew}
          error={isNew ? fieldError('id') : undefined}
          helper={t(isNew ? 'Phone.manage.id_helper' : 'Phone.manage.id_fixed')}
          placeholder={isNew ? 'scribe' : undefined}
          maxLength={64}
          verbatim
        />
        <TextField
          label={t('Phone.manage.account')}
          value={draft.matrix_user_id}
          onChange={(value) => set('matrix_user_id', value.trim())}
          onBlur={() => touch('matrix_user_id')}
          readOnly={!isNew}
          error={fieldError('matrix_user_id')}
          helper={t(isNew ? 'Phone.manage.account_helper' : 'Phone.manage.account_fixed')}
          placeholder={isNew ? '@agent:example.org' : undefined}
          maxLength={255}
          verbatim
        />
        <TextField
          label={t('Phone.manage.name')}
          value={draft.name}
          onChange={(value) => set('name', value)}
          onBlur={() => touch('name')}
          error={fieldError('name')}
          maxLength={AGENT_LIMITS.name}
        />
        <MultilineField
          label={t('Phone.manage.description')}
          value={draft.description}
          onChange={(value) => set('description', value)}
          helper={t('Phone.manage.description_helper')}
          maxLength={AGENT_LIMITS.description}
        />
      </Section>

      <Section title={t('Phone.manage.behaviour')}>
        <SwitchRow
          title={t('Phone.manage.enabled')}
          subtitle={t(draft.enabled ? 'Phone.manage.enabled_on' : 'Phone.manage.enabled_off')}
          checked={draft.enabled}
          onChange={(on) => set('enabled', on)}
        />
        <MultilineField
          label={t('Phone.manage.prompt')}
          value={draft.system_prompt}
          onChange={(value) => set('system_prompt', value)}
          onBlur={() => touch('system_prompt')}
          error={fieldError('system_prompt')}
          helper={t('Phone.manage.prompt_helper')}
          maxLength={AGENT_LIMITS.systemPrompt}
          minRows={4}
        />
      </Section>

      <Section title={t('Phone.manage.model_section')}>
        <ValueRow
          title={t('Phone.manage.provider')}
          value={provider}
          onClick={() => setSheet('provider')}
        />
        <ValueRow
          title={t('Phone.manage.model')}
          value={draft.model || t('Phone.manage.not_set')}
          error={fieldError('model')}
          onClick={() => setSheet('model')}
        />
        <SliderField
          label={t('Phone.manage.temperature')}
          value={draft.temperature}
          min={0}
          max={temperatureMax(draft.provider)}
          step={0.1}
          helper={t('Phone.manage.temperature_helper')}
          error={fieldError('temperature')}
          onChange={(value) => set('temperature', Math.round(value * 10) / 10)}
        />
        <ValueRow
          title={t('Phone.manage.max_tokens')}
          value={numberText(draft.max_tokens)}
          error={fieldError('max_tokens')}
          onClick={() => setSheet('max_tokens')}
        />
        <ValueRow
          title={t('Phone.manage.daily_limit')}
          value={
            Number.isFinite(draft.daily_request_limit)
              ? t('Phone.manage.daily_value', { count: draft.daily_request_limit })
              : ''
          }
          error={fieldError('daily_request_limit')}
          onClick={() => setSheet('daily_request_limit')}
        />
      </Section>

      <Section title={t('Pages.agentEncryption.section')}>
        <SwitchRow
          title={t('Pages.agentEncryption.enabled')}
          subtitle={t('Pages.agentEncryption.enabled_text', { provider })}
          checked={encrypted}
          onChange={(on) => {
            setDraft((previous) => withEncryption(previous, { enabled: on }));
            setFailure(undefined);
          }}
        />
        {encrypted && (
          <ValueRow
            title={t('Pages.agentEncryption.devices')}
            value={t(
              deviceTrust(draft) === 'any'
                ? 'Pages.agentEncryption.devices_any'
                : 'Pages.agentEncryption.devices_verified'
            )}
            onClick={() => setSheet('devices')}
          />
        )}
        {encrypted &&
          (!isNew && worksInEncryptedRooms(saved) ? (
            <AgentEncryptionStatus phone gateway={gateway} agent={saved} />
          ) : (
            <p className={css.sectionNote}>{t('Pages.agentEncryption.save_first')}</p>
          ))}
      </Section>

      <Section title={t('Phone.manage.rooms')}>
        <p className={css.sectionNote}>
          {enabledRooms > 0
            ? t('Phone.manage.rooms_shared', { provider })
            : t('Phone.manage.rooms_none')}
          {!encrypted && ` ${t('Pages.agentEncryption.rooms_hint')}`}
        </p>
        {!draft.matrix_user_id && candidates.length === 0 && (
          <EmptyState
            compact
            icon={Icons.User}
            title={t('Phone.manage.rooms_need_account_title')}
            text={t('Phone.manage.rooms_need_account')}
          />
        )}
        {draft.matrix_user_id && candidates.length === 0 && (
          <EmptyState
            compact
            icon={Icons.Hash}
            title={t('Phone.manage.rooms_empty_title')}
            text={t(encrypted ? 'Phone.manage.rooms_empty_encrypted' : 'Phone.manage.rooms_empty', {
              account: draft.matrix_user_id,
            })}
          />
        )}
        {roomLimit && (
          <p role="alert" className={classNames(css.sectionNote, css.critical)}>
            {t('Phone.manage.rooms_limit', { count: MAX_AGENT_ROOMS })}
          </p>
        )}
        {candidates.map((roomId) => {
          const policy = draft.rooms[roomId];
          return (
            <SwitchRow
              key={roomId}
              leading={<RoomRowAvatar roomId={roomId} size={32} />}
              title={roomLabel(roomId)}
              subtitle={roomNoteText(
                t,
                roomNotes(draft, roomId, !!mx.getRoom(roomId)?.hasEncryptionStateEvent()),
                policy?.allowed_senders.length ?? 0
              )}
              checked={!!policy || pendingRooms.has(roomId)}
              onChange={(on) => toggleRoom(roomId, on)}
            />
          );
        })}
      </Section>

      {!isNew && <AgentSchedules phone gateway={gateway} agent={saved} />}
      {!isNew && <AgentWebhooks phone gateway={gateway} agent={saved} />}

      {!isNew && (
        <Section title={t('Phone.manage.danger')}>
          <ListRow
            height={56}
            leading={
              <span className={classNames(listCss.sheetIcon, css.critical)}>
                <Icon src={Icons.Delete} size="200" />
              </span>
            }
            title={<span className={css.critical}>{t('Phone.manage.delete')}</span>}
            onClick={() => {
              setDeleteFailure(undefined);
              setSheet('delete');
            }}
          />
        </Section>
      )}

      <PickerSheet
        open={sheet === 'provider'}
        onClose={closeSheet}
        title={t('Phone.manage.provider')}
        options={(Object.keys(PROVIDER_NAMES) as ProviderId[]).map((id) => ({
          value: id,
          label: PROVIDER_NAMES[id],
        }))}
        selected={draft.provider}
        onSelect={(id) => {
          if (draft.provider !== id) {
            setDraft((previous) => withProvider(previous, id));
            setFailure(undefined);
          }
          setSheet(undefined);
        }}
      />

      <PickerSheet<DeviceTrust>
        open={sheet === 'devices'}
        onClose={closeSheet}
        title={t('Pages.agentEncryption.devices')}
        options={[
          {
            value: 'cross_signed',
            label: t('Pages.agentEncryption.devices_verified'),
            description: t('Pages.agentEncryption.devices_verified_text'),
          },
          {
            value: 'any',
            label: t('Pages.agentEncryption.devices_any'),
            description: t('Pages.agentEncryption.devices_any_text'),
          },
        ]}
        selected={deviceTrust(draft)}
        onSelect={(devices) => {
          setDraft((previous) => withEncryption(previous, { devices }));
          setFailure(undefined);
          setSheet(undefined);
        }}
      />

      <TextEditSheet
        open={!!editing}
        title={edit.title}
        initial={edit.initial}
        helper={edit.helper}
        numeric={edit.numeric}
        maxLength={edit.numeric ? 6 : AGENT_LIMITS.model}
        verbatim
        onClose={closeSheet}
        onDone={(value) => {
          edit.apply(value);
          if (editing) touch(editing);
          setSheet(undefined);
        }}
      />

      <ConfirmSheet
        open={sheet === 'confirm_provider'}
        onClose={closeSheet}
        title={t('Phone.manage.confirm_provider_title', { provider })}
        text={t('Phone.manage.confirm_provider', { count: enabledRooms, provider })}
        action={t('Phone.manage.confirm_provider_action')}
        busyAction={t('Phone.manage.saving')}
        busy={busy}
        onConfirm={save}
      />

      <ConfirmSheet
        open={sheet === 'delete'}
        onClose={closeSheet}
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
      />

      <ConfirmSheet
        open={discardOpen}
        onClose={keepEditing}
        title={t('Phone.manage.discard_title')}
        text={t('Phone.manage.discard_text')}
        cancelLabel={t('Phone.manage.keep_editing')}
        action={t('Phone.manage.discard')}
        critical
        onConfirm={() => leave()}
      />
    </FormScreen>
  );
}

function EditorLoader({
  gateway,
  agentId,
  back,
}: {
  gateway: AgentManagerConfig;
  agentId?: string;
  back: () => void;
}) {
  const { t } = useTranslation();
  const managed = useManagedAgents(gateway);
  const { agents, error, reload } = managed;

  if (agentId === undefined) {
    return <AgentForm gateway={gateway} saved={NEW_AGENT} isNew managed={managed} back={back} />;
  }
  const saved = agents?.find(({ id }) => id === agentId);
  if (saved) {
    return (
      <AgentForm
        key={agentId}
        gateway={gateway}
        saved={saved}
        isNew={false}
        managed={managed}
        back={back}
      />
    );
  }

  let content;
  if (agents) {
    content = <p className={css.state}>{t('Phone.manage.not_found')}</p>;
  } else if (error) {
    content = (
      <div role="alert" className={css.state}>
        <span>{t('Phone.manage.load_failed')}</span>
        <button type="button" className={listCss.flatButton} onClick={reload}>
          {t('Phone.common.try_again')}
        </button>
      </div>
    );
  } else {
    content = (
      <p role="status" className={css.state}>
        {t('Phone.manage.loading')}
      </p>
    );
  }
  return (
    <FormScreen title={t('Phone.agents.agent')} onBack={back}>
      {content}
    </FormScreen>
  );
}

/**
 * One agent's settings on the phone, or a new agent's: grouped fields, pickers in sheets,
 * Save in the app bar once something changed, and a question before unsaved changes are lost.
 * The Gateway validates and authorizes every save and delete again.
 */
export function AgentEditor() {
  const { t } = useTranslation();
  const { agentId } = useParams();
  const mx = useMatrixClient();
  const { agentManager } = useClientConfig();
  const back = usePhoneBack(getAgentsManagePath());

  if (!agentManager || !agentManagerAvailable(mx, agentManager)) {
    return (
      <FormScreen title={t('Phone.agents.manage')} onBack={back}>
        <EmptyState
          icon={Icons.Bot}
          title={t('Phone.agents.manage_unavailable')}
          text={t('Pages.agents.manage_unavailable_text')}
        />
      </FormScreen>
    );
  }
  return <EditorLoader gateway={agentManager} agentId={agentId} back={back} />;
}
