import React from 'react';
import { IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { ChoiceCards } from './ChoiceCards';
import { CreateRoomAccess } from './types';

type CreateRoomAccessSelectorProps = {
  value: CreateRoomAccess;
  onSelect: (value: CreateRoomAccess) => void;
  canRestrict?: boolean;
  disabled?: boolean;
  getIcon: (access: CreateRoomAccess) => IconSrc;
};
export function CreateRoomAccessSelector({
  value,
  onSelect,
  canRestrict,
  disabled,
  getIcon,
}: CreateRoomAccessSelectorProps) {
  const { t } = useTranslation();
  const choices = [
    {
      value: CreateRoomAccess.Restricted,
      title: t('Phone.create.access_space'),
      description: t('Phone.create.access_space_text'),
      icon: getIcon(CreateRoomAccess.Restricted),
    },
    {
      value: CreateRoomAccess.Private,
      title: t('Phone.create.access_private'),
      description: t('Phone.create.access_private_text'),
      icon: getIcon(CreateRoomAccess.Private),
    },
    {
      value: CreateRoomAccess.Public,
      title: t('Phone.create.access_public'),
      description: t('Phone.create.access_public_text'),
      icon: getIcon(CreateRoomAccess.Public),
    },
  ];

  return (
    <ChoiceCards
      label={t('Phone.create.access')}
      choices={canRestrict ? choices : choices.slice(1)}
      value={value}
      onSelect={onSelect}
      disabled={disabled}
    />
  );
}
