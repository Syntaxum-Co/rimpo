import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { haptic } from '../../../../plugins/android/ui';
import * as listCss from '../conversations/conversations.css';
import * as css from './room.css';

/** What is selected inside the element. */
const selectedIn = (element: HTMLElement | null): string => {
  const selection = window.getSelection();
  if (!element || !selection || selection.isCollapsed) return '';
  if (!element.contains(selection.anchorNode) || !element.contains(selection.focusNode)) return '';
  return selection.toString();
};

type SelectTextProps = {
  text: string;
  copied: boolean;
  onCopy: (text: string) => void;
};

/** A message's whole text, to copy a part of it with the system's own selection. */
export function SelectText({ text, copied, onCopy }: SelectTextProps) {
  const { t } = useTranslation();
  const textRef = useRef<HTMLParagraphElement>(null);
  const [selected, setSelected] = useState('');

  useEffect(() => {
    const update = () => setSelected(selectedIn(textRef.current));
    document.addEventListener('selectionchange', update);
    return () => {
      document.removeEventListener('selectionchange', update);
      // Android would keep the handles on screen after the text is gone.
      window.getSelection()?.removeAllRanges();
    };
  }, []);

  const label = selected ? t('Phone.message.copy_selection') : t('Phone.message.copy_all');
  return (
    <>
      <p className={css.sheetNote}>{t('Phone.message.select_hint')}</p>
      <p ref={textRef} className={css.selectText}>
        {text}
      </p>
      <div className={css.selectFooter}>
        <button
          type="button"
          className={listCss.fullButton}
          // Pressing the button must not clear the selection it copies.
          onMouseDown={(evt) => evt.preventDefault()}
          onClick={() => {
            haptic('tick');
            onCopy(selected || text);
          }}
        >
          <span aria-live="polite">{copied ? t('Phone.settings.copied') : label}</span>
        </button>
      </div>
    </>
  );
}
