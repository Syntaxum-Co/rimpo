import { style } from '@vanilla-extract/css';
import { toRem } from 'folds';

/**
 * Takes taps over 48 dp around a control drawn smaller, on touch screens only. The parent must
 * not clip it, and two of these must not sit closer than their areas allow.
 */
export const TouchTarget = style({
  position: 'relative',
  '@media': {
    '(pointer: coarse)': {
      selectors: {
        '&::after': {
          content: '""',
          position: 'absolute',
          top: '50%',
          left: '50%',
          width: `max(100%, ${toRem(48)})`,
          height: `max(100%, ${toRem(48)})`,
          transform: 'translate(-50%, -50%)',
        },
      },
    },
  },
});
