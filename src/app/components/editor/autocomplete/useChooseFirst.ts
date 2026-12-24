import { useEffect, useRef } from 'react';
import { isKeyHotkey } from 'is-hotkey';

/**
 * Enter in the field chooses the first of the list instead of sending the message. Comes before
 * the editor sees the key. Without a `choose` the key does what it always does.
 */
export const useChooseFirst = (choose: (() => void) | undefined) => {
  const current = useRef(choose);
  current.current = choose;
  useEffect(() => {
    const onKeyDown = (evt: KeyboardEvent) => {
      const field = document.activeElement?.getAttribute('contenteditable') === 'true';
      if (!current.current || !field || evt.isComposing || !isKeyHotkey('enter', evt)) return;
      evt.preventDefault();
      evt.stopPropagation();
      current.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
};
