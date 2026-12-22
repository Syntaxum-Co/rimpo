import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { EmojiGroupId } from '../../plugins/emoji';

export type IEmojiGroupLabels = Record<EmojiGroupId, string>;

export const useEmojiGroupLabels = (): IEmojiGroupLabels => {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      [EmojiGroupId.People]: t('Pages.emoji.people'),
      [EmojiGroupId.Nature]: t('Pages.emoji.nature'),
      [EmojiGroupId.Food]: t('Pages.emoji.food'),
      [EmojiGroupId.Activity]: t('Pages.emoji.activity'),
      [EmojiGroupId.Travel]: t('Pages.emoji.travel'),
      [EmojiGroupId.Object]: t('Pages.emoji.objects'),
      [EmojiGroupId.Symbol]: t('Pages.emoji.symbols'),
      [EmojiGroupId.Flag]: t('Pages.emoji.flags'),
    }),
    [t]
  );
};
