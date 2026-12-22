import React from 'react';
import { IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { ChoiceCards } from './ChoiceCards';
import { CreateRoomType } from './types';

type CreateRoomTypeSelectorProps = {
  value: CreateRoomType;
  onSelect: (value: CreateRoomType) => void;
  disabled?: boolean;
  getIcon: (type: CreateRoomType) => IconSrc;
};
export function CreateRoomTypeSelector({
  value,
  onSelect,
  disabled,
  getIcon,
}: CreateRoomTypeSelectorProps) {
  const { t } = useTranslation();
  return (
    <ChoiceCards
      label={t('Pages.create.type')}
      choices={[
        {
          value: CreateRoomType.TextRoom,
          title: t('Pages.create.type_text'),
          description: t('Pages.create.type_text_hint'),
          icon: getIcon(CreateRoomType.TextRoom),
        },
        {
          value: CreateRoomType.VoiceRoom,
          title: t('Pages.create.type_voice'),
          description: t('Pages.create.type_voice_hint'),
          icon: getIcon(CreateRoomType.VoiceRoom),
        },
      ]}
      value={value}
      onSelect={onSelect}
      disabled={disabled}
    />
  );
}
