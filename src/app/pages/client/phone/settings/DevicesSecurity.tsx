import React, { ReactNode, useCallback, useState } from 'react';
import { useAtom } from 'jotai';
import { AuthDict, AuthType, IAuthData, IMyDevice, MatrixError } from 'matrix-js-sdk';
import { CryptoApi } from 'matrix-js-sdk/lib/crypto-api';
import { useNavigate } from 'react-router-dom';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { getNativeSessionStorage } from '../../../../state/nativeSession';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useDeviceList, useSplitCurrentDevice } from '../../../../hooks/useDeviceList';
import { VerificationStatus } from '../../../../hooks/useDeviceVerificationStatus';
import { DeviceVerificationStatus } from '../../../../components/DeviceVerificationStatus';
import {
  useKeyBackupInfo,
  useKeyBackupStatus,
  useKeyBackupSync,
} from '../../../../hooks/useKeyBackup';
import { BackupProgressStatus, backupRestoreProgressAtom } from '../../../../state/backupRestore';
import { useAuthMetadata } from '../../../../hooks/useAuthMetadata';
import { useAccountManagementActions } from '../../../../hooks/useAccountManagement';
import { useSetting } from '../../../../state/hooks/settings';
import { settingsAtom } from '../../../../state/settings';
import { timeDayMonYear, timeHourMinute, today, yesterday } from '../../../../utils/time';
import { getSettingsPath, getVerifyDevicePath, withSearchParam } from '../../../pathUtils';
import {
  afterLayersClose,
  BottomSheet,
  ConfirmSheet,
  EmptyState,
  FormScreen,
  ListRow,
  Section,
  TextEditSheet,
  useRipple,
  WarningNote,
} from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { useThisDeviceVerification } from '../hooks/useThisDeviceVerification';
import {
  DeviceSecurity,
  passwordSession,
  recoveryRow,
  sessionName,
  settingsFailureKey,
  sortSessions,
  thisDeviceSecurity,
} from '../data/settings';
import { GoodSummary, RowIcon, useHasRecoveryKey, WarningSummary } from './common';
import * as formCss from '../chrome/forms.css';
import * as css from './settings.css';

// Session names are labels; the spec caps device display names loosely, Synapse at 100.
const MAX_SESSION_NAME = 100;

const looksLikePhone = (device: IMyDevice): boolean =>
  /android|iphone|ipad|mobile|phone/i.test(device.display_name ?? '');

const useLastActive = () => {
  const { t } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const [dateFormatString] = useSetting(settingsAtom, 'dateFormatString');
  return (ts?: number): string => {
    if (!ts) return t('Phone.settings.active_unknown');
    // "1:05 PM", as the phone's clock writes it, not "01:05 PM".
    const clock = timeHourMinute(ts, hour24Clock);
    const time = hour24Clock ? clock : clock.replace(/^0/, '');
    if (today(ts)) return t('Phone.settings.active_today', { time });
    if (yesterday(ts)) return t('Phone.settings.active_yesterday', { time });
    return t('Phone.settings.active_date', { date: timeDayMonYear(ts, dateFormatString) });
  };
};

/** This session: one calm row with its state, and Verify (or Set up) beside it when needed. */
function ThisDeviceRow({ device, security }: { device?: IMyDevice; security: DeviceSecurity }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  const name = device ? sessionName(device) : mx.getDeviceId() ?? '';

  let status: ReactNode = t('Phone.settings.checking');
  if (security === 'verified') status = <GoodSummary>{t('Phone.settings.verified')}</GoodSummary>;
  if (security === 'unverified') {
    status = <WarningSummary>{t('Phone.settings.not_verified')}</WarningSummary>;
  }
  if (security === 'setup') {
    status = <WarningSummary>{t('Phone.settings.secure_off')}</WarningSummary>;
  }
  const action =
    (security === 'unverified' && t('Phone.settings.verify')) ||
    (security === 'setup' && t('Phone.settings.set_up'));

  return (
    <div className={css.deviceRow}>
      <RowIcon src={Icons.Smartphone} />
      <div className={css.deviceText}>
        <span className={css.deviceName}>{name}</span>
        <span className={css.deviceStatus}>{status}</span>
      </div>
      {action && (
        <button
          ref={ref}
          type="button"
          className={css.tonalButton}
          onPointerDown={onPointerDown}
          onClick={() => navigate(getVerifyDevicePath())}
        >
          {action}
        </button>
      )}
    </div>
  );
}

/** The recovery key: whether secret storage really holds one, and the step a tap leads to. */
function RecoveryKeyRow({ security }: { security: DeviceSecurity }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { state, action } = recoveryRow({ hasRecovery: useHasRecoveryKey(), security });

  let summary: ReactNode = t('Phone.settings.checking');
  if (state === 'on') {
    summary =
      action === 'verify'
        ? t('Phone.settings.recovery_key_verify')
        : t('Phone.settings.recovery_key_on');
  }
  if (state === 'off')
    summary = <WarningSummary>{t('Phone.settings.recovery_key_off')}</WarningSummary>;
  if (state === 'off_elsewhere') {
    summary = <WarningSummary>{t('Phone.settings.recovery_key_elsewhere')}</WarningSummary>;
  }

  return (
    <ListRow
      leading={<RowIcon src={Icons.Key} />}
      title={t('Phone.settings.recovery_key')}
      subtitle={summary}
      trailing={
        action && (
          <span className={css.chevron}>
            <Icon src={Icons.ChevronRight} size="200" />
          </span>
        )
      }
      // /verify/ offers the recovery key to an unverified device, and setup to a new account.
      onClick={action ? () => navigate(getVerifyDevicePath()) : undefined}
    />
  );
}

function SessionRow({
  device,
  showVerification,
  crypto,
  onOpen,
}: {
  device: IMyDevice;
  showVerification: boolean;
  crypto?: CryptoApi;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const lastActive = useLastActive();
  // A session without a name is shown by its ID already.
  const named = sessionName(device) !== device.device_id;
  const summary = named
    ? `${lastActive(device.last_seen_ts)} · ${device.device_id}`
    : lastActive(device.last_seen_ts);
  return (
    <ListRow
      leading={<RowIcon src={looksLikePhone(device) ? Icons.Smartphone : Icons.Monitor} />}
      title={sessionName(device)}
      subtitle={
        showVerification && crypto ? (
          <DeviceVerificationStatus
            crypto={crypto}
            userId={mx.getSafeUserId()}
            deviceId={device.device_id}
          >
            {(status) =>
              status === VerificationStatus.Unverified ? (
                <>
                  <WarningSummary>{t('Phone.settings.session_unverified')}</WarningSummary>
                  {` · ${summary}`}
                </>
              ) : (
                summary
              )
            }
          </DeviceVerificationStatus>
        ) : (
          summary
        )
      }
      trailing={
        <span className={css.chevron}>
          <Icon src={Icons.ChevronRight} size="200" />
        </span>
      }
      onClick={onOpen}
    />
  );
}

/** The encryption backup: its state, and restoring from it in a sheet. */
function BackupRow({ crypto }: { crypto: CryptoApi }) {
  const { t } = useTranslation();
  const [progress, setProgress] = useAtom(backupRestoreProgressAtom);
  const enabled = useKeyBackupStatus(crypto);
  const info = useKeyBackupInfo(crypto);
  const [remaining, syncFailure] = useKeyBackupSync();
  const [open, setOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string>();

  const loading =
    restoring ||
    progress.status === BackupProgressStatus.Fetching ||
    progress.status === BackupProgressStatus.Loading;
  const percent =
    progress.status === BackupProgressStatus.Loading && progress.data.total > 0
      ? Math.round((progress.data.downloaded / progress.data.total) * 100)
      : 0;

  let summary: ReactNode;
  if (loading) summary = t('Phone.settings.backup_restoring', { percent });
  else if (syncFailure)
    summary = <WarningSummary>{t('Phone.settings.backup_failed')}</WarningSummary>;
  else if (remaining > 0) summary = t('Phone.settings.backup_syncing', { count: remaining });
  else if (enabled) summary = <GoodSummary>{t('Phone.settings.backup_on')}</GoodSummary>;
  else if (info === null)
    summary = <WarningSummary>{t('Phone.settings.backup_none')}</WarningSummary>;
  else if (info) summary = <WarningSummary>{t('Phone.settings.backup_off')}</WarningSummary>;
  else summary = t('Phone.settings.checking');

  const restore = async () => {
    setRestoring(true);
    setError(undefined);
    try {
      await crypto.restoreKeyBackup({ progressCallback: setProgress });
      setOpen(false);
    } catch (e) {
      setError(t(settingsFailureKey(e)));
    } finally {
      setRestoring(false);
    }
  };

  return (
    <>
      <ListRow
        leading={<RowIcon src={Icons.Backup} />}
        title={t('Phone.settings.backup')}
        subtitle={summary}
        onClick={() => {
          setError(undefined);
          setOpen(true);
        }}
      />
      <ConfirmSheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('Phone.settings.backup')}
        text={
          info
            ? t('Phone.settings.backup_keys', { count: Number(info.count ?? 0) })
            : t('Phone.settings.backup_none')
        }
        note={
          loading && (
            <progress
              className={css.progress}
              max={100}
              value={percent}
              aria-label={t('Phone.settings.backup_restoring', { percent })}
            />
          )
        }
        error={error}
        cancelLabel={t('Phone.common.done')}
        action={
          loading
            ? t('Phone.settings.backup_restoring', { percent })
            : t('Phone.settings.backup_restore')
        }
        actionDisabled={loading || !info}
        onConfirm={restore}
      />
    </>
  );
}

type Sheet = 'session' | 'rename' | 'sign_out' | 'sign_out_others' | 'password';

/**
 * Devices & security: this session's state as one row (with Verify when it needs it), the
 * other sessions to rename or sign out, and the recovery key and backup. Signing a session
 * out asks for the account password when the homeserver wants it (interactive auth).
 */
export function DevicesSecurity() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const crypto = mx.getCrypto();
  const back = usePhoneBack(getSettingsPath());
  const authMetadata = useAuthMetadata();
  const accountActions = useAccountManagementActions();
  const verification = useThisDeviceVerification();
  const security = thisDeviceSecurity(verification);
  const [devices, refreshDevices] = useDeviceList();
  const [currentDevice, otherDevices] = useSplitCurrentDevice(devices);
  const others = sortSessions(otherDevices ?? []);
  const lastActive = useLastActive();

  const [sheet, setSheet] = useState<Sheet>();
  const [selectedId, setSelectedId] = useState<string>();
  const [signingOut, setSigningOut] = useState<string[]>([]);
  const [authSession, setAuthSession] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const selected = others.find((device) => device.device_id === selectedId);
  const closeSheet = useCallback(() => {
    setSheet(undefined);
    setError(undefined);
  }, []);
  // A sheet opened from another one waits for the first to leave history.
  const switchSheet = (next: Sheet) => {
    setSheet(undefined);
    setError(undefined);
    afterLayersClose(() => setSheet(next));
  };

  const accountUrl = authMetadata?.account_management_uri ?? authMetadata?.issuer;

  const rename = async (value: string) => {
    if (!selected) return;
    const name = value.trim();
    if (!name) {
      setError(t('Phone.settings.name_required'));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await mx.setDeviceDetails(selected.device_id, { display_name: name });
      await refreshDevices();
      setSheet(undefined);
    } catch (e) {
      setError(t(settingsFailureKey(e)));
    } finally {
      setBusy(false);
    }
  };

  const signOutSessions = async (ids: string[], auth?: AuthDict) => {
    setBusy(true);
    setError(undefined);
    try {
      await mx.deleteMultipleDevices(ids, auth);
      await refreshDevices();
      setSheet(undefined);
    } catch (e) {
      const authData =
        e instanceof MatrixError && e.httpStatus === 401 && e.data?.flows
          ? (e.data as IAuthData)
          : undefined;
      const session = authData && passwordSession(authData);
      if (authData && !session) {
        // Only steps the phone can't do (e.g. single sign-on): plain words, no raw error.
        setError(t('Phone.settings.error_auth_unsupported'));
      } else if (session) {
        setAuthSession(session);
        if (auth) setError(t(settingsFailureKey(e)));
        else switchSheet('password');
      } else {
        setError(t(settingsFailureKey(e)));
      }
    } finally {
      setBusy(false);
    }
  };

  const requestSignOut = (ids: string[], next: Sheet) => {
    setSigningOut(ids);
    switchSheet(next);
  };

  return (
    <FormScreen title={t('Phone.settings.devices')} onBack={back} data-phone-settings>
      <Section title={t('Phone.settings.this_device')}>
        <ThisDeviceRow device={currentDevice} security={security} />
        {security === 'unverified' && (
          <p className={formCss.sectionNote}>{t('Phone.settings.verify_hint')}</p>
        )}
        {getNativeSessionStorage() === 'plaintext' && (
          <WarningNote>
            {t('Pages.settings.plain_session')}. {t('Pages.settings.plain_session_hint')}
          </WarningNote>
        )}
      </Section>

      <Section title={t('Phone.settings.recovery_section')}>
        <RecoveryKeyRow security={security} />
        {crypto && security === 'verified' ? (
          <BackupRow crypto={crypto} />
        ) : (
          <ListRow
            leading={<RowIcon src={Icons.Backup} />}
            title={t('Phone.settings.backup')}
            subtitle={t('Phone.settings.backup_needs_verify')}
          />
        )}
      </Section>

      <Section title={t('Phone.settings.other_sessions')}>
        {devices === undefined && (
          <p role="status" className={formCss.sectionNote}>
            {t('Phone.settings.loading_sessions')}
          </p>
        )}
        {devices && others.length === 0 && (
          <EmptyState
            compact
            icon={Icons.Smartphone}
            title={t('Phone.settings.no_other_sessions_title')}
            text={t('Phone.settings.no_other_sessions')}
          />
        )}
        {others.map((device) => (
          <SessionRow
            key={device.device_id}
            device={device}
            crypto={crypto}
            showVerification={security === 'verified'}
            onOpen={() => {
              setSelectedId(device.device_id);
              setError(undefined);
              setSheet('session');
            }}
          />
        ))}
        {others.length > 1 && !accountUrl && (
          <ListRow
            height={56}
            leading={<RowIcon src={Icons.LogOut} critical />}
            title={<span className={css.critical}>{t('Phone.settings.sign_out_others')}</span>}
            onClick={() => {
              setSigningOut(others.map((device) => device.device_id));
              setError(undefined);
              setSheet('sign_out_others');
            }}
          />
        )}
      </Section>

      <BottomSheet
        open={sheet === 'session'}
        onClose={closeSheet}
        title={selected ? sessionName(selected) : ''}
      >
        {selected && (
          <dl className={css.details}>
            <div>
              <dt className={css.detailLabel}>{t('Phone.settings.session_id')}</dt>
              <dd className={css.detailValue}>{selected.device_id}</dd>
            </div>
            <div>
              <dt className={css.detailLabel}>{t('Phone.settings.last_active')}</dt>
              <dd className={css.detailValue}>{lastActive(selected.last_seen_ts)}</dd>
            </div>
          </dl>
        )}
        <ListRow
          height={56}
          leading={<RowIcon src={Icons.Pencil} />}
          title={t('Phone.settings.rename')}
          onClick={() => switchSheet('rename')}
        />
        <ListRow
          height={56}
          leading={<RowIcon src={Icons.LogOut} critical />}
          title={<span className={css.critical}>{t('Phone.settings.sign_out')}</span>}
          onClick={() => {
            if (!selected) return;
            if (accountUrl) {
              // Sessions of an OIDC account end on its account page, as on desktop.
              setSheet(undefined);
              window.open(
                withSearchParam(accountUrl, {
                  action: accountActions.sessionEnd,
                  device_id: selected.device_id,
                }),
                '_blank'
              );
              return;
            }
            requestSignOut([selected.device_id], 'sign_out');
          }}
        />
      </BottomSheet>

      <TextEditSheet
        open={sheet === 'rename'}
        title={t('Phone.settings.rename_title')}
        label={t('Phone.settings.session_name')}
        initial={selected ? sessionName(selected) : ''}
        helper={t('Phone.settings.session_name_hint')}
        error={error}
        maxLength={MAX_SESSION_NAME}
        doneLabel={t('Phone.settings.save')}
        busyLabel={t('Phone.settings.saving')}
        busy={busy}
        onClose={closeSheet}
        onDone={rename}
      />

      <ConfirmSheet
        open={sheet === 'sign_out'}
        onClose={closeSheet}
        title={t('Phone.settings.sign_out_session_title', {
          name: selected ? sessionName(selected) : '',
        })}
        text={t('Phone.settings.sign_out_session_text')}
        error={error}
        action={t('Phone.settings.sign_out')}
        busyAction={t('Phone.settings.signing_out')}
        critical
        busy={busy}
        onConfirm={() => signOutSessions(signingOut)}
      />

      <ConfirmSheet
        open={sheet === 'sign_out_others'}
        onClose={closeSheet}
        title={t('Phone.settings.sign_out_others_title', { count: signingOut.length })}
        text={t('Phone.settings.sign_out_others_text')}
        error={error}
        action={t('Phone.settings.sign_out')}
        busyAction={t('Phone.settings.signing_out')}
        critical
        busy={busy}
        onConfirm={() => signOutSessions(signingOut)}
      />

      <TextEditSheet
        open={sheet === 'password'}
        title={t('Phone.settings.password_title')}
        label={t('Phone.settings.password')}
        initial=""
        type="password"
        autoComplete="current-password"
        error={error}
        doneLabel={t('Phone.common.continue')}
        busyLabel={t('Phone.settings.signing_out')}
        busy={busy}
        onClose={closeSheet}
        onDone={(password) => {
          if (!password) {
            setError(t('Phone.settings.password_required'));
            return;
          }
          signOutSessions(signingOut, {
            type: AuthType.Password,
            identifier: { type: 'm.id.user', user: mx.getSafeUserId() },
            password,
            session: authSession,
          });
        }}
      >
        {t('Phone.settings.password_text')}
      </TextEditSheet>
    </FormScreen>
  );
}
