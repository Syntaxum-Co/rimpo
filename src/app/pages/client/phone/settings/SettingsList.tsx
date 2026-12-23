import React, { useCallback, useState } from 'react';
import { Icon } from 'folds';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useSetting } from '../../../../state/hooks/settings';
import { settingsAtom } from '../../../../state/settings';
import { clientVersion } from '../../../../clientVersion';
import { logoutClient } from '../../../../../client/initMatrix';
import { useCalendarsOffered } from '../../../../features/calendar/useCalendars';
import { useCanManageAgents } from '../../welcome/useCanManageAgents';
import {
  getAgendaPath,
  getAgentsManagePath,
  getSavedPath,
  getSettingsSectionPath,
  getTasksPath,
} from '../../../pathUtils';
import { ConfirmSheet, FormScreen, Section, useRipple, WarningNote } from '../chrome';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { useThisDeviceVerification } from '../hooks/useThisDeviceVerification';
import {
  settingsFailureKey,
  SettingsSection,
  signOutWarning,
  thisDeviceSecurity,
} from '../data/settings';
import {
  GoodSummary,
  ProfilePicture,
  SettingsRow,
  useHasRecoveryKey,
  useOwnProfile,
  WarningSummary,
} from './common';
import { THEME_LABELS, themeChoice } from '../../../../features/settings/appearance/options';
import * as css from './settings.css';

const SECURITY_SUMMARY = {
  setup: 'Phone.settings.security_setup',
  verified: 'Phone.settings.security_verified',
  unverified: 'Phone.settings.security_unverified',
  checking: 'Phone.settings.security_checking',
} as const;

/** "Sign out?": the warning Cinny's logout dialog gives, then the session ends here. */
function SignOutSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const { crossSigningActive, status } = useThisDeviceVerification();
  const hasRecovery = useHasRecoveryKey();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const warning = signOutWarning({
    hasEncryptedRoom: mx.getRooms().some((room) => room.hasEncryptionStateEvent()),
    crossSigningActive,
    hasRecovery,
    status,
  });

  const signOut = async () => {
    setBusy(true);
    setError(undefined);
    try {
      // Reloads into sign-in once the session is gone.
      await logoutClient(mx);
    } catch (e) {
      setError(t(settingsFailureKey(e)));
      setBusy(false);
    }
  };

  return (
    <ConfirmSheet
      open={open}
      onClose={() => {
        setError(undefined);
        onClose();
      }}
      title={t('Phone.settings.sign_out_title')}
      text={t('Phone.settings.sign_out_text')}
      note={
        warning && (
          <WarningNote>
            {t(
              warning === 'unverified'
                ? 'Phone.settings.sign_out_unverified'
                : 'Phone.settings.sign_out_no_recovery'
            )}
          </WarningNote>
        )
      }
      error={error}
      action={t('Phone.settings.sign_out')}
      busyAction={t('Phone.settings.signing_out')}
      critical
      busy={busy}
      onConfirm={signOut}
    />
  );
}

/**
 * Profile and settings on the phone: the account on top, then one row per section, each a
 * pushed screen. Agents appears for workspace administrators (the Gateway decides).
 */
export function SettingsList() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const back = usePhoneBack();
  const profile = useOwnProfile();
  const canManageAgents = useCanManageAgents();
  const calendars = useCalendarsOffered();
  const security = thisDeviceSecurity(useThisDeviceVerification());
  const [useSystemTheme] = useSetting(settingsAtom, 'useSystemTheme');
  const [themeId] = useSetting(settingsAtom, 'themeId');
  const theme = themeChoice({ useSystemTheme, themeId });
  const [signOut, setSignOut] = useState(false);
  const closeSignOut = useCallback(() => setSignOut(false), []);
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();

  const open = (section: SettingsSection) => navigate(getSettingsSectionPath(section));

  const securitySummary = t(SECURITY_SUMMARY[security]);

  return (
    <FormScreen title={t('Phone.settings.title')} onBack={back} data-phone-settings>
      <Section>
        <button
          ref={ref}
          type="button"
          className={css.profile}
          onPointerDown={onPointerDown}
          onClick={() => open('account')}
        >
          <ProfilePicture profile={profile} size={64} />
          <span className={css.profileText}>
            <span className={css.profileName}>{profile.displayName}</span>
            <span className={css.profileId}>{profile.userId}</span>
          </span>
          <span className={css.chevron}>
            <Icon src={Icons.ChevronRight} size="200" />
          </span>
        </button>
      </Section>
      <Section>
        <SettingsRow
          icon={Icons.Bookmark}
          title={t('Room.header.saved')}
          summary={t('Pages.settings.saved_summary')}
          onClick={() => navigate(getSavedPath())}
        />
        <SettingsRow
          icon={Icons.Tasks}
          title={t('Tasks.mine')}
          summary={t('Tasks.mine_summary')}
          onClick={() => navigate(getTasksPath())}
        />
        {calendars && (
          <SettingsRow
            icon={Icons.Calendar}
            title={t('Calendar.title')}
            summary={t('Calendar.summary')}
            onClick={() => navigate(getAgendaPath())}
          />
        )}
      </Section>
      <Section>
        <SettingsRow
          icon={Icons.User}
          title={t('Phone.settings.account')}
          summary={t('Phone.settings.account_summary')}
          onClick={() => open('account')}
        />
        <SettingsRow
          icon={Icons.Bell}
          title={t('Phone.settings.notifications')}
          summary={t('Phone.settings.notifications_summary')}
          onClick={() => open('notifications')}
        />
        <SettingsRow
          icon={Icons.Palette}
          title={t('Phone.settings.appearance')}
          summary={t(THEME_LABELS[theme])}
          onClick={() => open('appearance')}
        />
        <SettingsRow
          icon={Icons.ShieldCheck}
          title={t('Phone.settings.devices')}
          summary={
            security === 'verified' ? (
              <GoodSummary>{securitySummary}</GoodSummary>
            ) : (
              (security === 'unverified' && <WarningSummary>{securitySummary}</WarningSummary>) ||
              securitySummary
            )
          }
          onClick={() => open('devices')}
        />
      </Section>
      <Section>
        {canManageAgents && (
          <SettingsRow
            icon={Icons.Bot}
            title={t('Phone.settings.agents')}
            summary={t('Phone.settings.agents_summary')}
            onClick={() => navigate(getAgentsManagePath())}
          />
        )}
        <SettingsRow
          icon={Icons.Info}
          title={t('Phone.settings.about')}
          summary={t('Phone.settings.about_summary', { version: clientVersion })}
          onClick={() => open('about')}
        />
      </Section>
      <Section>
        <SettingsRow
          icon={Icons.LogOut}
          title={t('Phone.settings.sign_out')}
          critical
          onClick={() => setSignOut(true)}
        />
      </Section>
      <SignOutSheet open={signOut} onClose={closeSignOut} />
    </FormScreen>
  );
}
