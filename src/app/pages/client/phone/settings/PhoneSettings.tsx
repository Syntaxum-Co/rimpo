import React from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { getSettingsPath, getSettingsSectionPath } from '../../../pathUtils';
import { isSettingsSection } from '../data/settings';
import { SettingsList } from './SettingsList';
import { AccountSettings } from './AccountSettings';
import { NotificationSettings } from './NotificationSettings';
import { AppearanceSettings } from './AppearanceSettings';
import { DevicesSecurity } from './DevicesSecurity';
import { AboutSettings } from './AboutSettings';

/**
 * Profile and settings on the phone (`/settings/` and `/settings/:section/`): native screens
 * over Cinny's settings logic. An unknown section goes back to the list.
 */
export function PhoneSettings() {
  const { section } = useParams();
  if (section === undefined) return <SettingsList />;
  // The section's name before desktop and phone shared one.
  if (section === 'general') {
    return <Navigate to={getSettingsSectionPath('appearance')} replace />;
  }
  if (!isSettingsSection(section)) return <Navigate to={getSettingsPath()} replace />;
  switch (section) {
    case 'account':
      return <AccountSettings />;
    case 'notifications':
      return <NotificationSettings />;
    case 'appearance':
      return <AppearanceSettings />;
    case 'devices':
      return <DevicesSecurity />;
    default:
      return <AboutSettings />;
  }
}
