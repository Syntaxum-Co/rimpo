import React, { ReactNode, useState } from 'react';
import FocusTrap from 'focus-trap-react';
import {
  Box,
  Button,
  config,
  Dialog,
  Icon,
  IconButton,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Scroll,
  Switch,
  Text,
} from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import type { AgentManagerConfig } from '../../../hooks/useClientConfig';
import { SequenceCard } from '../../../components/sequence-card';
import { SettingTile } from '../../../components/setting-tile';
import {
  BottomSheet,
  ConfirmSheet,
  ListRow,
  Section,
  SwitchRow,
  ValueRow,
} from '../../../pages/client/phone/chrome';
import { sheetActionButton } from '../../../pages/client/phone/chrome/chrome.css';
import * as formCss from '../../../pages/client/phone/chrome/forms.css';
import { useRoomLabel } from '../../../pages/client/phone/hooks/useRoomLabel';
import { sheetIcon } from '../../../pages/client/phone/conversations/conversations.css';
import { stopPropagation } from '../../../utils/keyboard';
import { SequenceCardStyle } from '../../settings/styles.css';
import type { ManagedAgent } from '../agentManagerApi';
import { ConfirmDialog } from '../ConfirmDialog';
import { useWebhooks } from './useWebhooks';
import {
  DOES,
  isComplete,
  NewWebhook,
  Webhook,
  webhookFailure,
  webhookProblem,
  WebhookSecret,
} from './webhookData';
import { WebhookFields } from './WebhookFields';
import { Copyable, SecretFields, TrustNote } from './WebhookParts';
import * as css from './Webhooks.css';

/** Desktop's face of the phone's sheet, for something to read rather than answer. */
function Panel({
  title,
  actions,
  children,
  onClose,
}: {
  title: string;
  actions: ReactNode;
  children: ReactNode;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            initialFocus: false,
            onDeactivate: onClose,
            clickOutsideDeactivates: true,
            escapeDeactivates: stopPropagation,
          }}
        >
          <Dialog
            role="dialog"
            aria-modal="true"
            aria-label={title}
            variant="Surface"
            style={{ width: 'min(32rem, calc(100vw - 2rem))', maxHeight: 'calc(100vh - 2rem)' }}
          >
            <Scroll size="300" hideTrack visibility="Hover">
              <Box direction="Column" gap="400" style={{ padding: config.space.S400 }}>
                <Box alignItems="Center" gap="200">
                  <Box grow="Yes" style={{ minWidth: 0 }}>
                    <Text as="h2" size="H4" truncate>
                      {title}
                    </Text>
                  </Box>
                  <IconButton
                    type="button"
                    size="300"
                    radii="300"
                    variant="Surface"
                    aria-label={t('Phone.common.close')}
                    onClick={onClose}
                  >
                    <Icon src={Icons.Cross} />
                  </IconButton>
                </Box>
                <div className={css.stack}>{children}</div>
                <Box gap="200" justifyContent="End" wrap="Wrap">
                  {actions}
                </Box>
              </Box>
            </Scroll>
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

type WebhooksProps = {
  gateway: AgentManagerConfig;
  /** The saved agent: webhooks belong to what the Gateway knows, not to a draft. */
  agent: ManagedAgent;
  phone?: boolean;
};

/**
 * The addresses where outside services send events that this agent posts or acts on: create one,
 * see its secret once, give it a new secret, revoke it.
 */
export function AgentWebhooks({ gateway, agent, phone }: WebhooksProps) {
  const { t, i18n } = useTranslation();
  const label = useRoomLabel();
  const { state, webhooks, reload, create, rotate, revoke } = useWebhooks(gateway, agent.id);
  const [open, setOpen] = useState<'create' | 'rotate' | 'revoke'>();
  // On the phone, questions about a webhook open over its sheet; on desktop they replace it.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selected, setSelected] = useState<Webhook>();
  const [draft, setDraft] = useState<NewWebhook>();
  const [keepPrevious, setKeepPrevious] = useState(true);
  const [issued, setIssued] = useState<WebhookSecret>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  if (state === 'off' || state === 'loading') return null;

  // As it is now, or as it was while its sheet slides away.
  const current = webhooks.find(({ id }) => id === selected?.id) ?? selected;
  const time = (value: string) =>
    new Date(value).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

  const start = (what: 'create' | 'rotate' | 'revoke') => {
    setFailure(undefined);
    setIssued(undefined);
    setKeepPrevious(true);
    if (what === 'create') {
      setDraft({ name: '', room_id: '', agent_id: agent.id, does: 'post', instructions: '' });
    }
    if (!phone) setDetailsOpen(false);
    setOpen(what);
  };
  const showDetails = (webhook: Webhook) => {
    setSelected(webhook);
    setDetailsOpen(true);
  };
  const close = () => {
    if (!busy) setOpen(undefined);
  };
  const edit = (next: NewWebhook) => {
    setDraft(next);
    setFailure(undefined);
  };
  const run = async (request: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setFailure(undefined);
    try {
      await request();
    } catch (error) {
      setFailure(webhookFailure(error));
    }
    setBusy(false);
  };

  const submitNew = () => {
    if (!draft) return;
    if (!isComplete(draft)) {
      setFailure('Webhooks.failure.incomplete');
      return;
    }
    // Instructions typed before choosing to only post are of no use.
    const instructions = draft.does === 'post' ? '' : draft.instructions;
    run(async () => {
      setIssued(await create({ ...draft, instructions }));
      if (!phone) setOpen(undefined);
    });
  };
  const submitRotate = () =>
    current &&
    run(async () => {
      setIssued(await rotate(current.id, keepPrevious));
      if (!phone) setOpen(undefined);
    });
  const submitRevoke = () =>
    current &&
    run(async () => {
      await revoke(current.id);
      setOpen(undefined);
      setDetailsOpen(false);
    });

  const failureText = failure && t(failure);
  // One line on the phone, so only what tells webhooks apart. Their sheet says the rest.
  const summary = (webhook: Webhook) => {
    const place = label(webhook.room_id);
    if (webhookProblem(webhook)) {
      return (
        <span className={formCss.critical}>
          {t(webhook.secret_ready ? 'Webhooks.last_refused' : 'Webhooks.needs_secret')}
        </span>
      );
    }
    return phone ? place : `${place} · ${t(DOES[webhook.does].label)}`;
  };

  const problem = current && webhookProblem(current);
  const details = current && (
    <>
      <div>
        <p className={css.text}>
          {label(current.room_id)} · {t(DOES[current.does].label)}
        </p>
        {(current.last_event_at || !problem) && (
          <p className={css.quiet}>
            {current.last_event_at
              ? t('Webhooks.last_event', { time: time(current.last_event_at) })
              : t('Webhooks.no_event')}
          </p>
        )}
      </div>
      {problem && (
        <p className={css.problem}>
          {current.secret_ready && problem !== 'Webhooks.last_refused'
            ? `${t('Webhooks.last_refused')}: ${t(problem)}`
            : t(problem)}
        </p>
      )}
      {current.does !== 'post' && (
        <div>
          <span className={css.quiet}>{t('Webhooks.instructions')}</span>
          <p className={css.text}>{current.instructions}</p>
        </div>
      )}
      <Copyable
        phone={phone}
        label={t('Webhooks.address')}
        copyLabel={t('Webhooks.copy_address')}
        value={current.address}
      />
      {current.previous_secret_until && (
        <p className={css.quiet}>
          {t('Webhooks.previous_until', { time: time(current.previous_secret_until) })}
        </p>
      )}
      {current.does !== 'start' && (
        <TrustNote phone={phone} roomId={current.room_id} account={agent.matrix_user_id} />
      )}
    </>
  );

  if (phone) {
    const secretSheet = issued && (
      <>
        <div className={css.phoneStack}>
          <SecretFields phone issued={issued} />
        </div>
        <div className={formCss.sheetActions}>
          <button type="button" className={sheetActionButton} onClick={close}>
            {t('Webhooks.done')}
          </button>
        </div>
      </>
    );
    const actions = (action: string, onConfirm: () => void) => (
      <>
        {failureText && (
          <p role="alert" className={`${formCss.sheetText} ${formCss.critical}`}>
            {failureText}
          </p>
        )}
        <div className={formCss.sheetActions}>
          <button type="button" className={sheetActionButton} onClick={close}>
            {t('Phone.common.cancel')}
          </button>
          <button
            type="button"
            className={sheetActionButton}
            aria-disabled={busy || undefined}
            onClick={onConfirm}
          >
            {busy ? t('Pages.agentEncryption.working') : action}
          </button>
        </div>
      </>
    );
    return (
      <Section title={t('Webhooks.title')}>
        <p className={formCss.sectionNote}>{t('Webhooks.text')}</p>
        {state === 'failed' ? (
          <ValueRow
            title={t('Phone.common.try_again')}
            value=""
            error={t('Webhooks.load_failed')}
            onClick={reload}
          />
        ) : (
          <>
            {webhooks.map((webhook) => (
              <ValueRow
                key={webhook.id}
                title={webhook.name}
                value={summary(webhook)}
                onClick={() => showDetails(webhook)}
              />
            ))}
            <ListRow
              height={56}
              leading={
                <span className={sheetIcon}>
                  <Icon src={Icons.Plus} size="200" />
                </span>
              }
              title={t('Webhooks.new')}
              onClick={() => start('create')}
            />
          </>
        )}

        <BottomSheet
          open={open === 'create'}
          onClose={close}
          title={t(issued ? 'Webhooks.secret_title' : 'Webhooks.new')}
        >
          {secretSheet ??
            (draft && (
              <div className={formCss.sheetForm}>
                <WebhookFields phone agent={agent} draft={draft} onChange={edit} />
                {actions(t('Webhooks.create'), submitNew)}
              </div>
            ))}
        </BottomSheet>

        <BottomSheet
          open={detailsOpen}
          onClose={() => setDetailsOpen(false)}
          title={current?.name ?? ''}
        >
          <div className={css.phoneStack}>{details}</div>
          <ListRow
            height={56}
            leading={
              <span className={sheetIcon}>
                <Icon src={Icons.Key} size="200" />
              </span>
            }
            title={t('Webhooks.rotate')}
            onClick={() => start('rotate')}
          />
          <ListRow
            height={56}
            critical
            leading={
              <span className={sheetIcon}>
                <Icon src={Icons.Delete} size="200" />
              </span>
            }
            title={t('Webhooks.revoke')}
            onClick={() => start('revoke')}
          />
        </BottomSheet>

        <BottomSheet
          open={open === 'rotate'}
          onClose={close}
          title={
            issued
              ? t('Webhooks.secret_title')
              : t('Webhooks.rotate_title', { name: current?.name })
          }
        >
          {secretSheet ?? (
            <div className={formCss.sheetForm}>
              <p className={formCss.sheetText}>{t('Webhooks.rotate_text')}</p>
              <SwitchRow
                title={t('Webhooks.keep')}
                subtitle={t('Webhooks.keep_text')}
                checked={keepPrevious}
                onChange={setKeepPrevious}
              />
              {actions(t('Webhooks.rotate_confirm'), submitRotate)}
            </div>
          )}
        </BottomSheet>

        <ConfirmSheet
          open={open === 'revoke'}
          title={t('Webhooks.revoke_title', { name: current?.name })}
          text={t('Webhooks.revoke_text')}
          error={failureText}
          action={t('Webhooks.revoke')}
          busyAction={t('Pages.agentEncryption.working')}
          critical
          busy={busy}
          onConfirm={submitRevoke}
          onClose={close}
        />
      </Section>
    );
  }

  return (
    <Box direction="Column" gap="100">
      <Text size="L400">{t('Webhooks.title')}</Text>
      <SequenceCard
        className={SequenceCardStyle}
        variant="SurfaceVariant"
        direction="Column"
        gap="400"
      >
        <SettingTile
          description={state === 'failed' ? t('Webhooks.load_failed') : t('Webhooks.text')}
          after={
            <Button
              type="button"
              size="300"
              radii="300"
              variant="Secondary"
              fill="Soft"
              onClick={state === 'failed' ? reload : () => start('create')}
            >
              <Text size="B300">
                {t(state === 'failed' ? 'Phone.common.try_again' : 'Webhooks.new')}
              </Text>
            </Button>
          }
        />
        {webhooks.map((webhook) => (
          <SettingTile
            key={webhook.id}
            title={webhook.name}
            description={summary(webhook)}
            after={
              <IconButton
                type="button"
                size="300"
                radii="300"
                variant="SurfaceVariant"
                aria-label={webhook.name}
                aria-haspopup="dialog"
                onClick={() => showDetails(webhook)}
              >
                <Icon size="200" src={Icons.ChevronRight} />
              </IconButton>
            }
          />
        ))}
      </SequenceCard>

      {open === 'create' && draft && (
        <ConfirmDialog
          title={t('Webhooks.new')}
          text={t('Webhooks.text')}
          error={failureText}
          action={t('Webhooks.create')}
          busyAction={t('Pages.agentEncryption.working')}
          busy={busy}
          onConfirm={submitNew}
          onClose={() => setOpen(undefined)}
        >
          <WebhookFields agent={agent} draft={draft} onChange={edit} />
        </ConfirmDialog>
      )}
      {open === 'rotate' && current && (
        <ConfirmDialog
          title={t('Webhooks.rotate_title', { name: current.name })}
          text={t('Webhooks.rotate_text')}
          error={failureText}
          action={t('Webhooks.rotate_confirm')}
          busyAction={t('Pages.agentEncryption.working')}
          busy={busy}
          onConfirm={submitRotate}
          onClose={() => setOpen(undefined)}
        >
          <SettingTile
            title={t('Webhooks.keep')}
            description={t('Webhooks.keep_text')}
            after={<Switch variant="Primary" value={keepPrevious} onChange={setKeepPrevious} />}
          />
        </ConfirmDialog>
      )}
      {open === 'revoke' && current && (
        <ConfirmDialog
          title={t('Webhooks.revoke_title', { name: current.name })}
          text={t('Webhooks.revoke_text')}
          error={failureText}
          action={t('Webhooks.revoke')}
          busyAction={t('Pages.agentEncryption.working')}
          critical
          busy={busy}
          onConfirm={submitRevoke}
          onClose={() => setOpen(undefined)}
        />
      )}
      {detailsOpen && current && (
        <Panel
          title={current.name}
          onClose={() => setDetailsOpen(false)}
          actions={
            <>
              <Button
                type="button"
                radii="300"
                variant="Critical"
                fill="Soft"
                onClick={() => start('revoke')}
              >
                <Text size="B400">{t('Webhooks.revoke')}</Text>
              </Button>
              <Button
                type="button"
                radii="300"
                variant="Secondary"
                fill="Soft"
                onClick={() => start('rotate')}
              >
                <Text size="B400">{t('Webhooks.rotate')}</Text>
              </Button>
            </>
          }
        >
          {details}
        </Panel>
      )}
      {issued && (
        <Panel
          title={t('Webhooks.secret_title')}
          onClose={() => setIssued(undefined)}
          actions={
            <Button type="button" radii="300" onClick={() => setIssued(undefined)}>
              <Text size="B400">{t('Webhooks.done')}</Text>
            </Button>
          }
        >
          <SecretFields issued={issued} />
        </Panel>
      )}
    </Box>
  );
}
