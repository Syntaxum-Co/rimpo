import { keyframes, style } from '@vanilla-extract/css';
import { DefaultReset, color, config } from 'folds';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';

const SlideUpAnime = keyframes({
  from: {
    transform: 'translateY(100%)',
  },
  to: {
    transform: 'translateY(0)',
  },
});

export const RoomViewTyping = style([
  DefaultReset,
  {
    padding: `0 ${config.space.S400}`,
    width: '100%',
    backgroundColor: color.Surface.Container,
    color: color.Surface.OnContainer,
    position: 'absolute',
    bottom: 0,
    '@media': {
      [MOTION_OK]: { animation: `${SlideUpAnime} ${duration.Fast} ${easing.Enter}` },
    },
  },
]);
export const TypingText = style({
  flexGrow: 1,
});
