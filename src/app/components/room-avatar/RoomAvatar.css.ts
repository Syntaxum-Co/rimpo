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

/** Initials on a tint of the room's own hue. */
export const Tint = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  height: '100%',
  backgroundColor: `color-mix(in srgb, var(--room-hue) 30%, ${color.Background.Container})`,
  color: `color-mix(in srgb, var(--room-hue) 72%, ${color.Background.OnContainer})`,
  fontWeight: 700,
});
