import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsPage } from '../../settings/SettingsPage';
import { ImagePack } from '../../../plugins/custom-emoji';
import { ImagePackView } from '../../../components/image-pack-view';
import { RoomPacks } from './RoomPacks';

type EmojisStickersProps = {
  requestClose: () => void;
};
export function EmojisStickers({ requestClose }: EmojisStickersProps) {
  const { t } = useTranslation();
  const [imagePack, setImagePack] = useState<ImagePack>();

  const handleImagePackViewClose = () => {
    setImagePack(undefined);
  };

  if (imagePack) {
    return <ImagePackView address={imagePack.address} requestClose={handleImagePackViewClose} />;
  }

  return (
    <SettingsPage title={t('Pages.settings.emojis')} requestClose={requestClose}>
      <RoomPacks onViewPack={setImagePack} />
    </SettingsPage>
  );
}
