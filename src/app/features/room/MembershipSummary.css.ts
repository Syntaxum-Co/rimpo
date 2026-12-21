import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';

/** Runs on with the text, also when that wraps. */
export const Chevron = style({ verticalAlign: 'middle' });

export const Summary = style({
  position: 'relative',
  minWidth: 0,
  padding: 0,
  border: 'none',
  borderRadius: toRem(4),
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
  selectors: {
    '&:hover': { color: color.Primary.Main },
    '&:focus-visible': {
      outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(2),
    },
    // The line stays quiet; the touch target around it is 48 px tall.
    '&::after': {
      content: '""',
      position: 'absolute',
      inset: `${toRem(-14)} ${toRem(-8)}`,
    },
  },
  '@media': {
    '(hover: hover)': { selectors: { '&::after': { content: 'none' } } },
  },
});
