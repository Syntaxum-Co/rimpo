import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';

export const RoomLayout = style({
  position: 'relative',
});

// Below 1200px the member list floats over the conversation instead of squeezing it.
export const MembersDrawerDock = style({
  display: 'flex',
  '@media': {
    '(max-width: 1199px)': {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      zIndex: 10,
      backgroundColor: color.Background.Container,
      boxShadow: `${toRem(-4)} 0 ${toRem(16)} rgba(0, 0, 0, 0.16)`,
    },
  },
});
