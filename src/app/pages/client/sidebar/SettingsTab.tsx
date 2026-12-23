import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SidebarItem, SidebarItemTooltip, SidebarAvatar } from '../../../components/sidebar';
import { UserAvatar } from '../../../components/user-avatar';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../utils/matrix';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { Settings } from '../../../features/settings';
import { useUserProfile } from '../../../hooks/useUserProfile';
import { OPEN_SETTINGS_EVENT } from '../../../plugins/desktopApp';
import { Modal500 } from '../../../components/Modal500';

export function SettingsTab() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const userId = mx.getUserId()!;
  const profile = useUserProfile(userId);

  const [settings, setSettings] = useState(false);

  const displayName = profile.displayName ?? getMxIdLocalPart(userId) ?? userId;
  const avatarUrl = profile.avatarUrl
    ? mxcUrlToHttp(mx, profile.avatarUrl, useAuthentication, 96, 96, 'crop') ?? undefined
    : undefined;

  const openSettings = () => setSettings(true);
  const closeSettings = () => setSettings(false);

  useEffect(() => {
    const open = (event: Event) => {
      event.preventDefault();
      setSettings(true);
    };
    // Before the listener for windows without this navigation.
    window.addEventListener(OPEN_SETTINGS_EVENT, open, { capture: true });
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, open, { capture: true });
  }, []);

  return (
    <SidebarItem active={settings}>
      <SidebarItemTooltip tooltip={t('Desktop.nav.settings')}>
        {(triggerRef) => (
          <SidebarAvatar
            as="button"
            aria-label={t('Desktop.nav.settings')}
            ref={triggerRef}
            size="300"
            radii="Pill"
            onClick={openSettings}
          >
            <UserAvatar userId={userId} src={avatarUrl} alt={displayName} />
          </SidebarAvatar>
        )}
      </SidebarItemTooltip>
      {settings && (
        <Modal500 requestClose={closeSettings}>
          <Settings requestClose={closeSettings} />
        </Modal500>
      )}
    </SidebarItem>
  );
}
