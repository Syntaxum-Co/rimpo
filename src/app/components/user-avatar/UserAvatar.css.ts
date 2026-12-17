import { style } from '@vanilla-extract/css';
import { color, config } from 'folds';

export const UserAvatar = style({
  backgroundColor: color.Secondary.Container,
  color: color.Secondary.OnContainer,
  textTransform: 'capitalize',

  selectors: {
    '&[data-image-loaded="true"]': {
      backgroundColor: 'transparent',
      // A faint edge, so a picture that is mostly transparent or matches the background
      // still reads as an avatar.
      outline: '1px solid rgba(128, 128, 128, 0.22)',
      outlineOffset: '-1px',
    },
  },
});

/** Lets the initial size itself to the avatar, from 16 px reaction faces to the profile hero. */
export const UserAvatarFallback = style({
  containerType: 'size',
});

export const UserInitial = style({
  fontSize: 'clamp(0.5625rem, 42cqmin, 3rem)',
  fontWeight: config.fontWeight.W600,
  lineHeight: 1,
  userSelect: 'none',
});
