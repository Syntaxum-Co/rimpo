import React from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsPage } from '../SettingsPage';
import { SystemNotification } from './SystemNotification';
import { AllMessagesNotifications } from './AllMessages';
import { SpecialMessagesNotifications } from './SpecialMessages';
import { KeywordMessagesNotifications } from './KeywordMessages';

type NotificationsProps = {
  requestClose: () => void;
};
export function Notifications({ requestClose }: NotificationsProps) {
  const { t } = useTranslation();
  return (
    <SettingsPage title={t('Phone.settings.notifications')} requestClose={requestClose}>
      <SystemNotification />
      <AllMessagesNotifications />
      <SpecialMessagesNotifications />
      <KeywordMessagesNotifications />
    </SettingsPage>
  );
}
