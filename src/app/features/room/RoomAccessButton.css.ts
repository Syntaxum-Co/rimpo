import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { Pressable } from '../../styles/Motion.css';

export const AccessButton = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  {
    display: 'inline-flex',
    alignItems: 'center',
    gap: config.space.S100,
    minWidth: 0,
    // Taller than its text, so it is easy to hit without moving the lines apart.
    padding: `${toRem(6)} ${toRem(6)}`,
    margin: `${toRem(-6)} 0 ${toRem(-6)} ${toRem(-6)}`,
    borderRadius: toRem(8),
    color: 'inherit',
    fontSize: toRem(13),
    lineHeight: toRem(18),
    cursor: 'pointer',
    selectors: {
      '&:hover, &[aria-expanded=true]': { color: color.Surface.OnContainer },
    },
  },
]);
