import React from 'react';
import { isMacOS } from '../../utils/user-agent';
import { KeySymbol } from '../../utils/key-symbol';
import * as css from './search.css';

const NAMES: Record<string, () => string> = {
  mod: () => (isMacOS() ? KeySymbol.Command : 'Ctrl'),
  shift: () => (isMacOS() ? KeySymbol.Shift : 'Shift'),
  up: () => '↑',
  down: () => '↓',
};

/** Key caps for a hotkey such as `mod+k`. */
export function Keys({ hotkey }: { hotkey: string }) {
  return (
    <span className={css.Keys}>
      {hotkey.split('+').map((key) => (
        <kbd key={key} className={css.Kbd}>
          {NAMES[key]?.() ?? (key.length === 1 ? key.toUpperCase() : key)}
        </kbd>
      ))}
    </span>
  );
}
