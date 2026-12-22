import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';

const SIZE = 32;

/** The reply icon in the space a pulled message leaves; mint once letting go will reply. */
export const Mark = style({
  position: 'absolute',
  left: toRem(12),
  zIndex: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(SIZE),
  height: toRem(SIZE),
  marginTop: toRem(SIZE / -2),
  borderRadius: '50%',
  opacity: 0,
  pointerEvents: 'none',
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
  transform: 'scale(0.85)',
  selectors: {
    '&[data-armed]': {
      backgroundColor: color.Primary.Main,
      color: color.Primary.OnMain,
      transform: 'none',
    },
  },
  '@media': {
    [MOTION_OK]: { transition: `transform ${duration.Base} ${easing.Soft}` },
  },
});
