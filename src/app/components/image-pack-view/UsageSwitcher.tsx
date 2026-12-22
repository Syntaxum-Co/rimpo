import React from 'react';
import { useTranslation } from 'react-i18next';
import { ImageUsage } from '../../plugins/custom-emoji';
import { SettingsSelect } from '../../features/settings/SettingsSelect';

export const useUsageStr = (): ((usage: ImageUsage[]) => string) => {
  const { t } = useTranslation();
  const getUsageStr = (usage: ImageUsage[]): string => {
    const sticker = usage.includes(ImageUsage.Sticker);
    const emoticon = usage.includes(ImageUsage.Emoticon);

    if (sticker && emoticon) return t('Pages.packs.both');
    if (sticker) return t('Pages.emoji.stickers');
    if (emoticon) return t('Pages.emoji.emojis');
    return t('Pages.packs.both');
  };
  return getUsageStr;
};

type UsageChoice = 'emoji' | 'sticker' | 'both';

const USAGES: Record<UsageChoice, ImageUsage[]> = {
  emoji: [ImageUsage.Emoticon],
  sticker: [ImageUsage.Sticker],
  both: [ImageUsage.Sticker, ImageUsage.Emoticon],
};
const CHOICES = Object.keys(USAGES) as UsageChoice[];

type UsageSwitcherProps = {
  usage: ImageUsage[];
  canEdit?: boolean;
  onChange: (usage: ImageUsage[]) => void;
};
export function UsageSwitcher({ usage, onChange, canEdit }: UsageSwitcherProps) {
  const { t } = useTranslation();
  const getUsageStr = useUsageStr();
  const current = getUsageStr(usage);

  return (
    <SettingsSelect
      label={t('Pages.packs.usage')}
      value={CHOICES.find((choice) => getUsageStr(USAGES[choice]) === current) ?? 'both'}
      options={CHOICES.map((choice) => ({ value: choice, label: getUsageStr(USAGES[choice]) }))}
      onChange={(choice) => onChange(USAGES[choice])}
      disabled={!canEdit}
    />
  );
}
