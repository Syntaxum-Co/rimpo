import React from 'react';
import { Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { BottomSheet, ListRow } from '../chrome';
import * as css from './conversations.css';

export type NewConversationAction = 'message' | 'room' | 'join' | 'space';

const ACTIONS: ReadonlyArray<{ key: NewConversationAction; label: string; icon: IconSrc }> = [
  { key: 'message', label: 'Phone.new.message', icon: Icons.Message },
  { key: 'room', label: 'Phone.new.room', icon: Icons.Hash },
  { key: 'join', label: 'Phone.new.join', icon: Icons.LogIn },
  { key: 'space', label: 'Phone.spaces.join_or_create', icon: Icons.Space },
];

type NewConversationSheetProps = {
  open: boolean;
  onClose: () => void;
  onChoose: (action: NewConversationAction) => void;
};

/** The FAB's sheet: start a direct message, create or join a room, or join or create a space. */
export function NewConversationSheet({ open, onClose, onChoose }: NewConversationSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} title={t('Phone.new.title')}>
      {ACTIONS.map(({ key, label, icon }) => (
        <ListRow
          key={key}
          height={56}
          leading={
            <span className={css.sheetIcon}>
              <Icon src={icon} size="200" />
            </span>
          }
          title={t(label)}
          onClick={() => onChoose(key)}
        />
      ))}
    </BottomSheet>
  );
}
