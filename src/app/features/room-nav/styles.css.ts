import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { duration, easing, MOTION_OK } from '../../styles/Motion.css';
import { rimpoAccent } from '../../../colors.css';

export const CategoryButton = style({
  flexGrow: 1,
  minWidth: 0,
});
export const CategoryButtonIcon = style({
  opacity: config.opacity.P400,
  selectors: { '&[data-closed=true]': { transform: 'rotate(-90deg)' } },
  '@media': { [MOTION_OK]: { transition: `transform ${duration.Base} ${easing.Standard}` } },
});

export const FilterChips = style({
  display: 'flex',
  gap: toRem(6),
});

export const FilterChip = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: toRem(6),
  height: toRem(28),
  padding: `0 ${toRem(12)}`,
  borderRadius: toRem(999),
  backgroundColor: color.Background.ContainerHover,
  color: color.Background.OnContainer,
  fontSize: toRem(13),
  fontWeight: config.fontWeight.W500,
  cursor: 'pointer',
  selectors: {
    '&:hover': { backgroundColor: color.Background.ContainerActive },
    '&[aria-pressed=true]': {
      backgroundColor: color.Primary.Container,
      color: color.Primary.OnContainer,
    },
    '&:focus-visible': {
      outline: `${toRem(2)} solid ${color.Primary.Main}`,
      outlineOffset: toRem(1),
    },
  },
});

export const FilterChipCount = style({
  minWidth: toRem(16),
  padding: `0 ${toRem(5)}`,
  borderRadius: toRem(999),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  fontSize: toRem(11),
  lineHeight: toRem(16),
  fontWeight: config.fontWeight.W600,
  textAlign: 'center',
  fontVariantNumeric: 'tabular-nums',
  selectors: {
    '&[data-mention=true]': {
      backgroundColor: rimpoAccent.Main,
      color: rimpoAccent.OnMain,
    },
  },
});

export const CaughtUp = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: config.space.S200,
  padding: `${toRem(40)} ${config.space.S400}`,
  color: color.Background.OnContainer,
});

/** A muted room stays readable (over 4.5:1 on the petrol sidebar) but steps back. */
export const Muted = style({ opacity: 0.55 });

export const Draft = style({
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  gap: toRem(3),
  color: color.Primary.Main,
  fontSize: toRem(11),
  fontWeight: config.fontWeight.W500,
});
