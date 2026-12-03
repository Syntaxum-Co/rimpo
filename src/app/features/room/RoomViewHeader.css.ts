import { style } from '@vanilla-extract/css';
import { config, toRem } from 'folds';

export const HeaderAvatar = style({
  width: toRem(28),
  height: toRem(28),
});

export const HeaderName = style({
  fontSize: toRem(16),
  fontWeight: config.fontWeight.W600,
});

export const HeaderTopic = style({
  fontSize: toRem(13),
  maxWidth: '100%',
  ':hover': {
    cursor: 'pointer',
    opacity: config.opacity.P500,
    textDecoration: 'underline',
  },
});
