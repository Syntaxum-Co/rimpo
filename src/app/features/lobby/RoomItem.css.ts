import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';

/** The room list's row, with room for a topic: flat until pointed at. */
export const RoomItemCard = style({
  '@media': {
    [MOTION_OK]: { transition: `background-color ${duration.Fast} ${easing.Standard}` },
  },
  minHeight: toRem(48),
  padding: `${config.space.S100} ${config.space.S200} ${config.space.S100} ${config.space.S500}`,
  borderRadius: toRem(8),
  position: 'relative',
  selectors: {
    '&:hover, &:focus-within': {
      backgroundColor: color.SurfaceVariant.Container,
    },
    '&[data-dragging=true]': {
      opacity: config.opacity.Disabled,
    },
  },
});

/** The room's name. Its hit area is the whole row. */
export const RoomOpen = style({
  all: 'unset',
  boxSizing: 'border-box',
  minWidth: 0,
  cursor: 'pointer',
  selectors: {
    '&::after': {
      content: '',
      position: 'absolute',
      inset: 0,
      borderRadius: toRem(8),
    },
    '&:focus-visible::after': {
      outline: `${toRem(2)} solid ${color.Primary.Main}`,
      outlineOffset: toRem(-2),
    },
  },
});

/** What stays clickable above the row's own hit area. */
export const RoomActions = style({
  position: 'relative',
  zIndex: 1,
});

export const RoomProfileTopic = style({
  cursor: 'pointer',
  ':hover': {
    textDecoration: 'underline',
  },
});
export const ErrorNameContainer = style({
  gap: toRem(2),
});
