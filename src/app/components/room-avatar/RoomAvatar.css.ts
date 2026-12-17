import { style } from '@vanilla-extract/css';
import { color } from 'folds';

export const RoomAvatar = style({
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
