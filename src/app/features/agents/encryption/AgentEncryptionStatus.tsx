import React, { ReactNode, useId, useState } from 'react';
import classNames from 'classnames';
import { Box, Button, Icon, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import type { AgentManagerConfig } from '../../../hooks/useClientConfig';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { PasswordInput } from '../../../components/password-input';
import { ConfirmSheet, TextEditSheet } from '../../../pages/client/phone/chrome';
import { FadeIn } from '../../../styles/Motion.css';
import type { ManagedAgent } from '../agentManagerApi';
import { ConfirmDialog } from '../ConfirmDialog';
import { personName } from '../approvals/approvalData';
import { actionProblem, EncryptionAction, groupedKey, stateCopy } from './encryptionData';
import { useAgentEncryption } from './useAgentEncryption';
import * as css from './Encryption.css';

const ICONS = { good: Icons.Check, quiet: Icons.RecentClock, bad: Icons.Warning };

type Accepting = { userId: string; key: string };
type Question = { kind: EncryptionAction } | ({ kind: 'accept' } & Accepting);

type ConfirmProps = {
  phone?: boolean;
  open: boolean;
  title: string;
  text: string;
  action: string;
  error?: string;
  busy: boolean;
  critical?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

function Confirm({ phone, open, ...question }: ConfirmProps) {
  const { t } = useTranslation();
  const busyAction = t('Pages.agentEncryption.working');
  if (phone) return <ConfirmSheet open={open} busyAction={busyAction} {...question} />;
  return open ? <ConfirmDialog busyAction={busyAction} {...question} /> : null;
}

/** Asks for the agent account's password. It lives in the field until sent or closed. */
function PasswordDialog({
  text,
  error,
  busy,
  onDone,
  onClose,
}: {
  text: string;
  error?: string;
  busy: boolean;
  onDone: (password: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [password, setPassword] = useState('');
  return (
    <ConfirmDialog
      title={t('Pages.agentEncryption.identity_title')}
      text={text}
      error={error}
      action={t('Pages.agentEncryption.identity_confirm')}
      busyAction={t('Pages.agentEncryption.working')}
      busy={busy}
      critical
      onConfirm={() => password && onDone(password)}
      onClose={onClose}
    >
      <Box direction="Column" gap="100">
        <Text as="label" htmlFor={id} size="L400">
          {t('Pages.agentEncryption.identity_password')}
        </Text>
        <PasswordInput
          id={id}
          size="400"
          radii="300"
          autoComplete="off"
          value={password}
          onChange={(event) => setPassword(event.currentTarget.value)}
        />
      </Box>
    </ConfirmDialog>
  );
}

type StatusProps = {
  gateway: AgentManagerConfig;
  /** The saved agent: the Gateway knows nothing of a draft. */
  agent: ManagedAgent;
  phone?: boolean;
};

/**
 * How an agent's own device is doing in encrypted rooms, what an operator has to do when it
 * isn't working, and the people whose identity changed since the agent first saw them.
 */
export function AgentEncryptionStatus({ gateway, agent, phone }: StatusProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const encryption = useAgentEncryption(gateway, agent.id);
  const { status, failed } = encryption;
  const [question, setQuestion] = useState<Question>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  // Kept while a phone sheet slides away, so that its text doesn't change under it.
  const [lastAccept, setLastAccept] = useState<Accepting>({ userId: '', key: '' });

  const ask = (next: Question) => {
    setProblem(undefined);
    if (next.kind === 'accept') setLastAccept(next);
    setQuestion(next);
  };
  const close = () => setQuestion(undefined);
  const run = async (kind: Question['kind'], request: () => Promise<void>) => {
    setBusy(true);
    setProblem(undefined);
    try {
      await request();
      close();
    } catch (error) {
      setProblem(actionProblem(kind, error));
    }
    setBusy(false);
  };

  const button = (label: string, onClick: () => void) => (
    <div className={css.actions}>
      <Button
        type="button"
        className={phone ? css.actionPhone : undefined}
        size="400"
        radii="300"
        variant="Secondary"
        fill="Soft"
        onClick={onClick}
      >
        <Text as="span" size="B400">
          {label}
        </Text>
      </Button>
    </div>
  );

  let content: ReactNode;
  if (!status) {
    content = failed ? (
      <>
        <p role="alert" className={css.problem}>
          {t('Pages.agentEncryption.status_failed')}
        </p>
        {button(t('Phone.common.try_again'), encryption.reload)}
      </>
    ) : (
      <p role="status" className={css.quiet}>
        {t('Pages.agentEncryption.status_loading')}
      </p>
    );
  } else {
    const copy = stateCopy(status.state);
    const changed = Object.entries(status.changed_identities).filter(([, keys]) => keys.length);
    content = (
      <>
        <div className={css.block} role="status" data-encryption-state={status.state}>
          <h3 className={css.title}>
            <span className={css.icon[copy.tone]}>
              <Icon size="200" src={ICONS[copy.tone]} aria-hidden />
            </span>
            {t(copy.title)}
          </h3>
          <p className={css.text}>{t(copy.text)}</p>
          {copy.tone === 'bad' && (
            <p className={css.quiet}>{t('Pages.agentEncryption.quiet_until_fixed')}</p>
          )}
        </div>
        {copy.action &&
          button(
            t(
              copy.action === 'reset'
                ? 'Pages.agentEncryption.reset'
                : 'Pages.agentEncryption.identity'
            ),
            () => copy.action && ask({ kind: copy.action })
          )}
        {status.fingerprint && (
          <dl className={css.facts}>
            <div>
              <dt className={css.factName}>{t('Pages.agentEncryption.fingerprint')}</dt>
              <dd className={css.key}>{groupedKey(status.fingerprint)}</dd>
            </div>
            {status.device_id && (
              <div>
                <dt className={css.factName}>{t('Pages.settings.device_id')}</dt>
                <dd className={css.key}>{status.device_id}</dd>
              </div>
            )}
          </dl>
        )}
        {changed.length > 0 && (
          <ul className={css.list} aria-label={t('Pages.agentEncryption.changed')}>
            {changed.map(([userId, keys]) => {
              const name = personName(mx, userId);
              return (
                <li key={userId} className={css.person} data-changed-identity={userId}>
                  <h3 className={css.title}>
                    <span className={css.warn}>
                      <Icon size="200" src={Icons.Warning} aria-hidden />
                    </span>
                    {t('Pages.agentEncryption.changed_title', { name })}
                  </h3>
                  <p className={css.quiet}>{userId}</p>
                  <p className={css.text}>{t('Pages.agentEncryption.changed_text', { name })}</p>
                  <dl className={css.facts}>
                    <div>
                      <dt className={css.factName}>
                        {t('Pages.agentEncryption.new_key', { count: keys.length })}
                      </dt>
                      {keys.map((key) => (
                        <dd key={key} className={css.key}>
                          {groupedKey(key)}
                        </dd>
                      ))}
                    </div>
                  </dl>
                  {keys.length === 1 ? (
                    button(t('Pages.agentEncryption.accept'), () =>
                      ask({ kind: 'accept', userId, key: keys[0] })
                    )
                  ) : (
                    <p className={css.text}>{t('Pages.agentEncryption.several_keys')}</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </>
    );
  }

  const errorText = problem && t(problem);
  const identityText = t('Pages.agentEncryption.identity_text', { account: agent.matrix_user_id });
  const acceptName = personName(mx, lastAccept.userId);
  const sendPassword = (password: string) => {
    if (password) run('identity', () => encryption.replaceIdentity(password));
  };

  return (
    <div className={classNames(css.stack, FadeIn, phone && css.phone)}>
      {content}
      <Confirm
        phone={phone}
        open={question?.kind === 'reset'}
        title={t('Pages.agentEncryption.reset_title', { name: agent.name || agent.id })}
        text={t('Pages.agentEncryption.reset_text')}
        action={t('Pages.agentEncryption.reset_confirm')}
        error={errorText}
        busy={busy}
        critical
        onConfirm={() => run('reset', encryption.reset)}
        onClose={close}
      />
      <Confirm
        phone={phone}
        open={question?.kind === 'accept'}
        title={t('Pages.agentEncryption.accept_title', { name: acceptName })}
        text={t('Pages.agentEncryption.accept_text', {
          name: acceptName,
          address: lastAccept.userId,
        })}
        action={t('Pages.agentEncryption.accept_confirm')}
        error={errorText}
        busy={busy}
        critical
        onConfirm={() =>
          run('accept', () => encryption.acceptIdentity(lastAccept.userId, lastAccept.key))
        }
        onClose={close}
      />
      {phone && (
        <TextEditSheet
          open={question?.kind === 'identity'}
          title={t('Pages.agentEncryption.identity_title')}
          label={t('Pages.agentEncryption.identity_password')}
          initial=""
          type="password"
          autoComplete="off"
          error={errorText}
          doneLabel={t('Pages.agentEncryption.identity_confirm')}
          busyLabel={t('Pages.agentEncryption.working')}
          busy={busy}
          onDone={sendPassword}
          onClose={close}
        >
          {identityText}
        </TextEditSheet>
      )}
      {!phone && question?.kind === 'identity' && (
        <PasswordDialog
          text={identityText}
          error={errorText}
          busy={busy}
          onDone={sendPassword}
          onClose={close}
        />
      )}
    </div>
  );
}
