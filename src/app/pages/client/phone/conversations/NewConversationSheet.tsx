import React from 'react';
import { Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { BottomSheet, ListRow } from '../chrome';
import * as css from './conversations.css';

export type NewConversationAction = 'message' | 'room' | 'join' | 'space' | 'explore';

type Action = { key: NewConversationAction; label: string; icon: IconSrc; hint?: string };

const ACTIONS: ReadonlyArray<Action> = [
  {
    key: 'message',
    label: 'Phone.new.message',
    icon: Icons.Message,
    hint: 'Phone.new.message_hint',
  },
  { key: 'room', label: 'Phone.new.room', icon: Icons.Hash },
  { key: 'join', label: 'Phone.new.join', icon: Icons.LogIn },
  {
    key: 'explore',
    label: 'Pages.explore.explore_rooms',
    icon: Icons.Explore,
    hint: 'Pages.explore.explore_rooms_hint',
  },
  { key: 'space', label: 'Phone.spaces.join_or_create', icon: Icons.Space },
];

type NewConversationSheetProps = {
  open: boolean;
  onClose: () => void;
  onChoose: (action: NewConversationAction) => void;
};

/** The FAB's sheet: start a direct message, create, join or find a room, or join or create a space. */
export function NewConversationSheet({ open, onClose, onChoose }: NewConversationSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} title={t('Phone.new.title')}>
      {ACTIONS.map(({ key, label, icon, hint }) => (
        <ListRow
          key={key}
          height={hint ? 72 : 56}
          leading={
            <span className={css.sheetIcon}>
              <Icon src={icon} size="200" />
            </span>
          }
          title={t(label)}
          subtitle={hint && t(hint)}
          onClick={() => onChoose(key)}
        />
      ))}
    </BottomSheet>
  );
}
