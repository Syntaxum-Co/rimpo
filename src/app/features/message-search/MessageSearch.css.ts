import { style } from '@vanilla-extract/css';
import { DefaultReset, color, config, toRem } from 'folds';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';

/** The filter chip of the room lists: filled when it is on, no border, no check mark. */
export const FilterChip = style([
  DefaultReset,
  {
    display: 'inline-flex',
    alignItems: 'center',
    gap: toRem(6),
    maxWidth: toRem(240),
    height: toRem(32),
    padding: `0 ${toRem(12)}`,
    borderRadius: toRem(999),
    backgroundColor: color.SurfaceVariant.Container,
    color: color.SurfaceVariant.OnContainer,
    fontSize: toRem(13),
    fontWeight: config.fontWeight.W500,
    cursor: 'pointer',
    '@media': {
      [MOTION_OK]: { transition: `background-color ${duration.Fast} ${easing.Standard}` },
    },
    selectors: {
      '&:hover': { backgroundColor: color.SurfaceVariant.ContainerHover },
      '&[aria-pressed=true], &[data-active=true]': {
        backgroundColor: color.Primary.Container,
        color: color.Primary.OnContainer,
      },
      '&:focus-visible': {
        outline: `${toRem(2)} solid ${color.Primary.Main}`,
        outlineOffset: toRem(1),
      },
    },
  },
]);

export const FilterChipText = style({
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
