import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsPage } from '../SettingsPage';
import { GlobalPacks } from './GlobalPacks';
import { UserPack } from './UserPack';
import { ImagePack } from '../../../plugins/custom-emoji';
import { ImagePackView } from '../../../components/image-pack-view';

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
      <UserPack onViewPack={setImagePack} />
      <GlobalPacks onViewPack={setImagePack} />
    </SettingsPage>
  );
}
