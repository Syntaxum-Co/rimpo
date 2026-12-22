import React from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsPage } from '../SettingsPage';
import { MatrixId } from './MatrixId';
import { Profile } from './Profile';
import { ContactInformation } from './ContactInfo';
import { IgnoredUserList } from './IgnoredUserList';

type AccountProps = {
  requestClose: () => void;
};
export function Account({ requestClose }: AccountProps) {
  const { t } = useTranslation();
  return (
    <SettingsPage title={t('Phone.settings.account')} requestClose={requestClose}>
      <Profile />
      <MatrixId />
      <ContactInformation />
      <IgnoredUserList />
    </SettingsPage>
  );
}
