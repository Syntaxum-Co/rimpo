import React, { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmojiBoardTab } from '../../../../components/emoji-board';
import { BottomSheet } from '../chrome';
import * as css from './room.css';

type EmojiSheetProps = {
  open: boolean;
  onClose: () => void;
  tab: EmojiBoardTab;
  onTabChange: (tab: EmojiBoardTab) => void;
  /** Cinny's emoji board; the sheet gives it the full width and a fixed height. */
  children: ReactNode;
};

const TABS: ReadonlyArray<{ tab: EmojiBoardTab; label: string }> = [
  { tab: EmojiBoardTab.Emoji, label: 'Phone.composer.emoji_tab' },
  { tab: EmojiBoardTab.Sticker, label: 'Phone.composer.stickers_tab' },
];

/**
 * The composer's emoji and sticker board as a bottom sheet instead of a popout, with 48 dp
 * tabs in place of the board's small ones. Back closes it.
 */
export function EmojiSheet({ open, onClose, tab, onTabChange, children }: EmojiSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} label={t('Phone.composer.emoji')}>
      <div className={css.emojiTabs} role="tablist" aria-label={t('Phone.composer.emoji')}>
        {TABS.map((item) => (
          <button
            key={item.tab}
            type="button"
            role="tab"
            className={css.emojiTab}
            aria-selected={tab === item.tab}
            onClick={() => onTabChange(item.tab)}
          >
            {t(item.label)}
          </button>
        ))}
      </div>
      <div className={css.emojiSheet} role="tabpanel">
        {children}
      </div>
    </BottomSheet>
  );
}
