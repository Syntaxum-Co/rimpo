import React from 'react';
import { Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { BottomSheet, ListRow } from '../chrome';
import * as css from './conversations.css';

export type NewConversationAction = 'message' | 'room' | 'join';

const ACTIONS: ReadonlyArray<{ key: NewConversationAction; label: string; icon: IconSrc }> = [
  { key: 'message', label: 'Phone.new.message', icon: Icons.Message },
  { key: 'room', label: 'Phone.new.room', icon: Icons.Hash },
  { key: 'join', label: 'Phone.new.join', icon: Icons.LogIn },
];

type NewConversationSheetProps = {
  open: boolean;
  onClose: () => void;
  onChoose: (action: NewConversationAction) => void;
};

/** The FAB's sheet: start a direct message, create a room, or join one by address. */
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
