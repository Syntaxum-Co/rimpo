import { keyframes, style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';

export const RoomLayout = style({
  position: 'relative',
});

const panelIn = keyframes({ from: { opacity: 0, transform: `translateX(${toRem(16)})` } });
const panelOut = keyframes({ to: { opacity: 0, transform: `translateX(${toRem(16)})` } });

// Below 1200px the panel floats over the conversation instead of squeezing it.
export const SidePanelDock = style({
  display: 'flex',
  borderLeft: `${config.borderWidth.B300} solid ${color.Surface.ContainerLine}`,
  '@media': {
    '(max-width: 1199px)': {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      zIndex: 10,
      overflow: 'hidden',
      borderRadius: `${toRem(14)} 0 0 ${toRem(14)}`,
      backgroundColor: color.Background.Container,
      boxShadow: `${toRem(-4)} 0 ${toRem(24)} rgba(0, 0, 0, 0.14)`,
    },
    [MOTION_OK]: { animation: `${panelIn} ${duration.Slow} ${easing.Enter} backwards` },
  },
});

export const SidePanelClosing = style({
  pointerEvents: 'none',
  '@media': {
    [MOTION_OK]: { animation: `${panelOut} ${duration.Base} ${easing.Exit} forwards` },
  },
});
