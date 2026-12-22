import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { PreviewLabels } from '../data/preview';

/** The preview words in the device language. */
export const usePreviewLabels = (): PreviewLabels => {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      encrypted: t('Phone.preview.encrypted'),
      you: t('Phone.preview.you'),
      image: t('Phone.preview.image'),
      video: t('Phone.preview.video'),
      audio: t('Phone.preview.audio'),
      voice: t('Voice.message'),
      file: t('Phone.preview.file'),
    }),
    [t]
  );
};
