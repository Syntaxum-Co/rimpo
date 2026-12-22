import { style } from '@vanilla-extract/css';
import { DefaultReset, color, config, toRem } from 'folds';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';

/** The done control: a 22 dp circle in a target of 48 on touch screens and 32 elsewhere. */
export const Check = style([
  DefaultReset,
  {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: toRem(32),
    height: toRem(32),
    borderRadius: '50%',
    color: 'inherit',
    cursor: 'pointer',
    '@media': { '(pointer: coarse)': { width: toRem(48), height: toRem(48) } },
    selectors: {
      '&:disabled': { cursor: 'default' },
      '&:focus-visible': {
        outline: `${config.borderWidth.B600} solid ${color.Other.FocusRing}`,
        outlineOffset: toRem(-2),
      },
    },
  },
]);

export const Circle = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(22),
  height: toRem(22),
  borderRadius: '50%',
  border: `${toRem(2)} solid color-mix(in srgb, currentColor 60%, transparent)`,
  '@media': {
    [MOTION_OK]: {
      transition: `background-color ${duration.Fast} ${easing.Standard}, border-color ${duration.Fast} ${easing.Standard}`,
    },
  },
  selectors: {
    [`button${Check}:hover:not(:disabled) &`]: { borderColor: color.Primary.Main },
  },
});

export const CircleDone = style({
  borderColor: color.Primary.Main,
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
});

/** Shown to those who can't change the task. */
export const CircleFixed = style({ borderStyle: 'dashed' });
