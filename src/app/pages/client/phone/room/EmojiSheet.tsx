import React, { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BottomSheet } from '../chrome';
import * as css from './room.css';

type EmojiSheetProps = {
  open: boolean;
  onClose: () => void;
  /** Cinny's emoji board; the sheet gives it the full width and a fixed height. */
  children: ReactNode;
};

/** The composer's emoji board as a bottom sheet instead of a popout. Back closes it. */
export function EmojiSheet({ open, onClose, children }: EmojiSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} label={t('Phone.composer.emoji')}>
      <div className={css.emojiSheet}>{children}</div>
    </BottomSheet>
  );
}
