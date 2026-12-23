import React from 'react';
import { Button, Icon, IconButton, Spinner, Text } from 'folds';
import type { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useTimeoutToggle } from '../../../hooks/useTimeoutToggle';
import { useRoomLabel } from '../../../pages/client/phone/hooks/useRoomLabel';
import { copyToClipboard } from '../../../utils/dom';
import { useWorkSourcesEditor } from '../../work-notices/useWorkSourcesEditor';
import type { WebhookSecret } from './webhookData';
import * as css from './Webhooks.css';

type CopyableProps = { label: string; copyLabel: string; value: string; phone?: boolean };

/** Something to paste into the service's settings. */
export function Copyable({ label, copyLabel, value, phone }: CopyableProps) {
  const { t } = useTranslation();
  const [copied, showCopied] = useTimeoutToggle(2000);
  return (
    <div className={css.value}>
      <div className={css.valueText}>
        <span className={css.quiet} role="status">
          {copied ? t('Webhooks.copied') : label}
        </span>
        <p className={css.mono}>{value}</p>
      </div>
      <IconButton
        type="button"
        className={phone ? css.copyPhone : css.copy}
        size="400"
        radii={phone ? 'Pill' : '300'}
        variant="Surface"
        fill="None"
        aria-label={copyLabel}
        onClick={() => {
          copyToClipboard(value);
          showCopied();
        }}
      >
        <Icon size="200" src={copied ? Icons.Check : Icons.Copy} />
      </IconButton>
    </div>
  );
}

/** What the service needs, right after creating a webhook or its new secret. */
export function SecretFields({ issued, phone }: { issued: WebhookSecret; phone?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <p className={css.text}>{t('Webhooks.secret_text', { name: issued.name })}</p>
      <Copyable
        phone={phone}
        label={t('Webhooks.address')}
        copyLabel={t('Webhooks.copy_address')}
        value={issued.address}
      />
      <Copyable
        phone={phone}
        label={t('Webhooks.secret')}
        copyLabel={t('Webhooks.copy_secret')}
        value={issued.secret}
      />
    </>
  );
}

type TrustProps = { account: string; phone?: boolean };

function RoomTrustNote({ room, account, phone }: TrustProps & { room: Room }) {
  const { t } = useTranslation();
  const label = useRoomLabel();
  const { accounts, canEdit, busy, error, trust } = useWorkSourcesEditor(room);
  if (accounts.some(({ userId }) => userId === account)) return null;
  return (
    <div className={css.trust}>
      <p className={css.text}>
        {t('Webhooks.untrusted', { room: label(room.roomId), account })}
        {!canEdit && ` ${t('Webhooks.ask_trust')}`}
      </p>
      {error && (
        <p role="alert" className={css.problem}>
          {t(error)}
        </p>
      )}
      {canEdit && (
        <Button
          type="button"
          size={phone ? '400' : '300'}
          radii="300"
          variant="Secondary"
          fill="Soft"
          disabled={!!busy}
          before={busy ? <Spinner size="100" variant="Secondary" /> : undefined}
          onClick={() => trust(account)}
        >
          <Text size="B300">{t('Webhooks.trust')}</Text>
        </Button>
      )}
    </div>
  );
}

/** Says that a room shows the agent's events as text, and changes it for who may. */
export function TrustNote({ roomId, ...props }: TrustProps & { roomId: string }) {
  const room = useMatrixClient().getRoom(roomId);
  return room && <RoomTrustNote room={room} {...props} />;
}
