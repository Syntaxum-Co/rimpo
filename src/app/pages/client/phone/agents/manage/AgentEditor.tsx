import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Room } from 'matrix-js-sdk';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../../icons';
import { useMatrixClient } from '../../../../../hooks/useMatrixClient';
import { AgentManagerConfig, useClientConfig } from '../../../../../hooks/useClientConfig';
import {
  agentManagerAvailable,
  ManagedAgent,
} from '../../../../../features/agents/agentManagerApi';
import {
  AGENT_LIMITS,
  MAX_AGENT_ROOMS,
  AgentField,
  AgentFieldError,
  agentChanged,
  GatewayFailure,
  gatewayFailure,
  NEW_AGENT,
  needsProviderConfirmation,
  temperatureMax,
  validateAgent,
  withProvider,
  withRoom,
} from '../../../../../features/agents/managedAgent';
import { ManagedAgents, useManagedAgents } from '../../../../../features/agents/useManagedAgents';
import { PROVIDER_NAMES, ProviderId } from '../../../../../features/agents/providers';
import { getAgentsManagePath } from '../../../../pathUtils';
import { afterLayersClose, BackLayer, BottomSheet, ListRow } from '../../chrome';
import { usePhoneBack } from '../../room/PhoneRoom';
import { RoomRowAvatar } from '../../chrome/RoomRowAvatar';
import { useRoomLabel } from '../../hooks/useRoomLabel';
import * as listCss from '../../conversations/conversations.css';
import { ManageScreen } from './ManageAgents';
import { MultilineField, Section, SliderField, SwitchRow, TextField, ValueRow } from './fields';
import * as css from './manage.css';

type Sheet =
  | 'provider'
  | 'model'
  | 'max_tokens'
  | 'daily_request_limit'
  | 'confirm_provider'
  | 'delete';

type EditSheet = Extract<Sheet, 'model' | 'max_tokens' | 'daily_request_limit'>;

/** Rooms an agent can be given: joined, unencrypted, not spaces. */
const eligible = (room: Room): boolean =>
  room.getMyMembership() === 'join' && !room.isSpaceRoom() && !room.hasEncryptionStateEvent();

/**
 * Rooms the agent could answer in: eligible rooms its account is in too, plus those it already
 * has, the saved ones first (toggling a room does not move it). Members load lazily, so the
 * eligible rooms' members are fetched once first.
 */
const useRoomCandidates = (agent: ManagedAgent, saved: ManagedAgent): string[] => {
  const mx = useMatrixClient();
  const label = useRoomLabel();
  const [loaded, setLoaded] = useState(0);
  const account = agent.matrix_user_id;
  const enabled = Object.keys(agent.rooms);
  const first = Object.keys(saved.rooms);

  useEffect(() => {
    let alive = true;
    Promise.allSettled(
      mx
        .getRooms()
        .filter(eligible)
        .map((room) => room.loadMembersIfNeeded())
    ).then(() => {
      if (alive) setLoaded((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [mx]);

  return useMemo(() => {
    const ids = new Set(enabled);
    if (account) {
      mx.getRooms()
        .filter((room) => eligible(room) && room.getMember(account)?.membership === 'join')
        .forEach((room) => ids.add(room.roomId));
    }
    // The saved rooms first, then the others, each by name.
    const on = new Set(first);
    return [...ids].sort(
      (a, b) => Number(on.has(b)) - Number(on.has(a)) || label(a).localeCompare(label(b))
    );
    // `enabled` is a fresh array each render; its contents are what matter. `loaded` re-reads
    // the rooms once their members are in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mx, account, enabled.join(','), first.join(','), label, loaded]);
};

/** A sheet with one field and Done: the model ID and the numeric limits. */
function EditValueSheet({
  open,
  title,
  initial,
  numeric,
  helper,
  onDone,
  onClose,
}: {
  open: boolean;
  title: string;
  initial: string;
  numeric?: boolean;
  helper?: string;
  onDone: (value: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initial);
  const [shownFor, setShownFor] = useState(open);
  // Each opening starts from the current value.
  if (open !== shownFor) {
    setShownFor(open);
    if (open) setValue(initial);
  }
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      <form
        className={css.sheetForm}
        onSubmit={(event) => {
          event.preventDefault();
          onDone(value);
        }}
      >
        <TextField
          label={title}
          value={value}
          onChange={setValue}
          helper={helper}
          inputMode={numeric ? 'numeric' : 'text'}
          maxLength={numeric ? 6 : AGENT_LIMITS.model}
          verbatim
          autoFocus
        />
        <div className={listCss.confirmActions}>
          <button type="button" className={listCss.flatButton} onClick={onClose}>
            {t('Phone.common.cancel')}
          </button>
          <button type="submit" className={listCss.flatButton}>
            {t('Phone.common.done')}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}

const FIELD_ERROR_KEYS: Record<Exclude<AgentFieldError, 'range'>, string> = {
  required: 'Phone.manage.error_required',
  id_format: 'Phone.manage.error_id_format',
  id_reserved: 'Phone.manage.error_id_reserved',
  id_taken: 'Phone.manage.error_id_taken',
  matrix_id: 'Phone.manage.error_matrix_id',
};

const SAVE_FAILURE_KEYS: Record<GatewayFailure | 'check', string> = {
  check: 'Phone.manage.save_check',
  conflict: 'Phone.manage.save_conflict',
  invalid: 'Phone.manage.save_invalid',
  forbidden: 'Phone.manage.save_forbidden',
  not_found: 'Phone.manage.save_not_found',
  unavailable: 'Phone.manage.save_unavailable',
};

// Long enough for back's popstate and the screen under it to render.
const LEAVE_SETTLE_MS = 250;

const numberText = (value: number): string => (Number.isFinite(value) ? String(value) : '');
const parseNumber = (text: string): number => (text.trim() ? Number(text.trim()) : NaN);

type FormProps = {
  saved: ManagedAgent;
  isNew: boolean;
  managed: ManagedAgents;
  back: () => void;
};

function AgentForm({ saved, isNew, managed, back }: FormProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const roomLabel = useRoomLabel();
  const [draft, setDraft] = useState(saved);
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
  const candidates = useRoomCandidates(draft, saved);

  const takenIds = useMemo(() => (managed.agents ?? []).map(({ id }) => id), [managed.agents]);
  const errors = validateAgent(draft, { isNew, takenIds });
  const dirty = agentChanged(saved, draft);
  const provider = PROVIDER_NAMES[draft.provider];

  const set = <K extends keyof ManagedAgent>(key: K, value: ManagedAgent[K]) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setFailure(undefined);
  };
  const touch = (field: AgentField) => setTouched((previous) => new Set(previous).add(field));
  const closeSheet = useCallback(() => setSheet(undefined), []);

  const errorText = (field: AgentField, code?: AgentFieldError): string | undefined => {
    if (!code || !(attempted || touched.has(field))) return undefined;
    if (code !== 'range') return t(FIELD_ERROR_KEYS[code]);
    if (field === 'temperature') {
      return t('Phone.manage.error_range', { min: 0, max: temperatureMax(draft.provider) });
    }
    const limits = field === 'max_tokens' ? AGENT_LIMITS.maxTokens : AGENT_LIMITS.dailyRequests;
    return t('Phone.manage.error_range', { min: limits.min, max: limits.max });
  };
  const fieldError = (field: AgentField) => errorText(field, errors[field]);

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
      await managed.save(draft);
      leave();
    } catch (error) {
      setSheet(undefined);
      setFailure(gatewayFailure(error));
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
    if (needsProviderConfirmation(saved, draft, isNew)) {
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
    <ManageScreen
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
        <p role="alert" className={css.alert}>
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

      <Section title={t('Phone.manage.rooms')}>
        <p className={css.sectionNote}>
          {enabledRooms > 0
            ? t('Phone.manage.rooms_shared', { provider })
            : t('Phone.manage.rooms_none')}
        </p>
        {!draft.matrix_user_id && candidates.length === 0 && (
          <p className={css.sectionNote}>{t('Phone.manage.rooms_need_account')}</p>
        )}
        {draft.matrix_user_id && candidates.length === 0 && (
          <p className={css.sectionNote}>
            {t('Phone.manage.rooms_empty', { account: draft.matrix_user_id })}
          </p>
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
              subtitle={
                policy
                  ? t('Phone.manage.room_senders', { count: policy.allowed_senders.length })
                  : undefined
              }
              checked={!!policy || pendingRooms.has(roomId)}
              onChange={(on) => toggleRoom(roomId, on)}
            />
          );
        })}
      </Section>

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

      <BottomSheet
        open={sheet === 'provider'}
        onClose={closeSheet}
        title={t('Phone.manage.provider')}
      >
        {(Object.keys(PROVIDER_NAMES) as ProviderId[]).map((id) => (
          <ListRow
            key={id}
            height={56}
            title={PROVIDER_NAMES[id]}
            trailing={
              draft.provider === id && (
                <span className={css.choiceCheck}>
                  <Icon src={Icons.Check} size="200" />
                  <span className={listCss.srOnly}>{t('Phone.common.selected')}</span>
                </span>
              )
            }
            onClick={() => {
              if (draft.provider !== id) {
                setDraft((previous) => withProvider(previous, id));
                setFailure(undefined);
              }
              setSheet(undefined);
            }}
          />
        ))}
      </BottomSheet>

      <EditValueSheet
        open={!!editing}
        title={edit.title}
        initial={edit.initial}
        helper={edit.helper}
        numeric={edit.numeric}
        onClose={closeSheet}
        onDone={(value) => {
          edit.apply(value);
          if (editing) touch(editing);
          setSheet(undefined);
        }}
      />

      <BottomSheet
        open={sheet === 'confirm_provider'}
        onClose={closeSheet}
        title={t('Phone.manage.confirm_provider_title', { provider })}
      >
        <div className={listCss.confirm}>
          <span>{t('Phone.manage.confirm_provider', { count: enabledRooms, provider })}</span>
          <div className={listCss.confirmActions}>
            <button type="button" className={listCss.flatButton} onClick={closeSheet}>
              {t('Phone.common.cancel')}
            </button>
            <button
              type="button"
              className={listCss.flatButton}
              aria-disabled={busy}
              onClick={() => !busy && save()}
            >
              {busy ? t('Phone.manage.saving') : t('Phone.manage.confirm_provider_action')}
            </button>
          </div>
        </div>
      </BottomSheet>

      <BottomSheet
        open={sheet === 'delete'}
        onClose={closeSheet}
        title={t('Phone.manage.delete_title', { name: saved.name || saved.id })}
      >
        <div className={listCss.confirm}>
          <span>{t('Phone.manage.delete_confirm')}</span>
          {deleteFailure && (
            <span role="alert" className={listCss.error}>
              {deleteFailure === 'forbidden'
                ? t('Phone.manage.delete_forbidden')
                : t('Phone.manage.delete_failed')}
            </span>
          )}
          <div className={listCss.confirmActions}>
            <button type="button" className={listCss.flatButton} onClick={closeSheet}>
              {t('Phone.common.cancel')}
            </button>
            <button
              type="button"
              className={listCss.criticalButton}
              aria-disabled={busy}
              onClick={() => !busy && remove()}
            >
              {busy ? t('Phone.manage.deleting') : t('Phone.manage.delete_action')}
            </button>
          </div>
        </div>
      </BottomSheet>

      <BottomSheet open={discardOpen} onClose={keepEditing} title={t('Phone.manage.discard_title')}>
        <div className={listCss.confirm}>
          <span>{t('Phone.manage.discard_text')}</span>
          <div className={listCss.confirmActions}>
            <button type="button" className={listCss.flatButton} onClick={keepEditing}>
              {t('Phone.manage.keep_editing')}
            </button>
            <button type="button" className={listCss.criticalButton} onClick={() => leave()}>
              {t('Phone.manage.discard')}
            </button>
          </div>
        </div>
      </BottomSheet>
    </ManageScreen>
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
    return <AgentForm saved={NEW_AGENT} isNew managed={managed} back={back} />;
  }
  const saved = agents?.find(({ id }) => id === agentId);
  if (saved) {
    return <AgentForm key={agentId} saved={saved} isNew={false} managed={managed} back={back} />;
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
    <ManageScreen title={t('Phone.agents.agent')} onBack={back}>
      {content}
    </ManageScreen>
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
      <ManageScreen title={t('Phone.agents.manage')} onBack={back}>
        <p className={css.state}>{t('Phone.agents.manage_unavailable')}</p>
      </ManageScreen>
    );
  }
  return <EditorLoader gateway={agentManager} agentId={agentId} back={back} />;
}
