import { keyframes, style } from '@vanilla-extract/css';
import { easing, MOTION_OK } from './Motion.css';

const ring = keyframes({
  '20%': { transform: 'rotate(5deg)' },
  '50%': { transform: 'rotate(-4deg)' },
  '80%': { transform: 'rotate(2deg)' },
});

/** The caller's picture answers the ringtone once, as the call comes in. */
export const CallAvatarAnimation = style({
  '@media': { [MOTION_OK]: { animation: `${ring} 450ms ${easing.Standard}` } },
});
