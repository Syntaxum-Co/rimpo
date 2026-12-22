import React, { CSSProperties } from 'react';
import { Badge, Box, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { EmojiBoardTab } from '../types';

const styles: CSSProperties = {
  cursor: 'pointer',
};

export function EmojiBoardTabs({
  tab,
  onTabChange,
}: {
  tab: EmojiBoardTab;
  onTabChange: (tab: EmojiBoardTab) => void;
}) {
  const { t } = useTranslation();
  return (
    <Box gap="100" role="group">
      <Badge
        style={styles}
        as="button"
        variant="Primary"
        fill={tab === EmojiBoardTab.Sticker ? 'Soft' : 'None'}
        radii="Pill"
        aria-pressed={tab === EmojiBoardTab.Sticker}
        size="500"
        onClick={() => onTabChange(EmojiBoardTab.Sticker)}
      >
        <Text as="span" size="L400">
          {t('Pages.emoji.stickers')}
        </Text>
      </Badge>
      <Badge
        style={styles}
        as="button"
        variant="Primary"
        fill={tab === EmojiBoardTab.Emoji ? 'Soft' : 'None'}
        radii="Pill"
        aria-pressed={tab === EmojiBoardTab.Emoji}
        size="500"
        onClick={() => onTabChange(EmojiBoardTab.Emoji)}
      >
        <Text as="span" size="L400">
          {t('Pages.emoji.emojis')}
        </Text>
      </Badge>
    </Box>
  );
}
