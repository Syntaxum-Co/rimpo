import React from 'react';
import { Box, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { SettingsPage } from '../../settings/SettingsPage';
import { usePowerLevels } from '../../../hooks/usePowerLevels';
import { useRoom } from '../../../hooks/useRoom';
import {
  RoomProfile,
  RoomEncryption,
  RoomHistoryVisibility,
  RoomJoinRules,
  RoomLocalAddresses,
  RoomPublishedAddresses,
  RoomPublish,
  RoomUpgrade,
} from '../../common-settings/general';
import { useRoomCreators } from '../../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../../hooks/useRoomPermissions';
import { RoomWorkSources } from '../../work-notices/RoomWorkSources';

type GeneralProps = {
  requestClose: () => void;
};
export function General({ requestClose }: GeneralProps) {
  const { t } = useTranslation();
  const room = useRoom();
  const powerLevels = usePowerLevels(room);
  const creators = useRoomCreators(room);
  const permissions = useRoomPermissions(creators, powerLevels);

  return (
    <SettingsPage title={t('Pages.manage.general')} requestClose={requestClose}>
      <RoomProfile permissions={permissions} />
      <Box direction="Column" gap="100">
        <Text size="L400">{t('Pages.settings.options')}</Text>
        <RoomJoinRules permissions={permissions} />
        <RoomHistoryVisibility permissions={permissions} />
        <RoomEncryption permissions={permissions} />
        <RoomPublish permissions={permissions} />
      </Box>
      <Box direction="Column" gap="100">
        <Text size="L400">{t('Pages.manage.addresses')}</Text>
        <RoomPublishedAddresses permissions={permissions} />
        <RoomLocalAddresses permissions={permissions} />
      </Box>
      <RoomWorkSources />
      <Box direction="Column" gap="100">
        <Text size="L400">{t('Pages.create.advanced')}</Text>
        <RoomUpgrade permissions={permissions} requestClose={requestClose} />
      </Box>
    </SettingsPage>
  );
}
