import React, { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BottomSheet } from '../chrome';
import * as css from './room.css';

type ReactionSheetProps = { open: boolean; onClose: () => void; children: ReactNode };

/** Who reacted with what (Cinny's reaction viewer), as a bottom sheet. Back closes it. */
export function ReactionSheet({ open, onClose, children }: ReactionSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} label={t('Phone.message.reactions')}>
      <div className={css.reactionSheet}>{children}</div>
    </BottomSheet>
  );
}
