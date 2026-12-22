import React from 'react';
import { Box, toRem, config, Icon, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';

export function NoStickerPacks() {
  const { t } = useTranslation();
  return (
    <Box
      style={{ padding: `${toRem(60)} ${config.space.S500}` }}
      alignItems="Center"
      justifyContent="Center"
      direction="Column"
      gap="300"
    >
      <Icon size="600" src={Icons.Sticker} />
      <Box direction="Inherit">
        <Text align="Center">{t('Pages.emoji.no_stickers')}</Text>
        <Text priority="300" align="Center" size="T200">
          {t('Pages.emoji.no_stickers_hint')}
        </Text>
      </Box>
    </Box>
  );
}
