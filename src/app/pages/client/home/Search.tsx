import React from 'react';
import { useTranslation } from 'react-i18next';
import { MessageSearchPage } from '../../../features/message-search';
import { useHomeRooms } from './useHomeRooms';

export function HomeSearch() {
  const { t } = useTranslation();
  const rooms = useHomeRooms();

  return <MessageSearchPage scopeName={t('Room.search.home')} rooms={rooms} />;
}
