import { keyframes } from '@vanilla-extract/css';
import { recipe } from '@vanilla-extract/recipes';
import { color, config, toRem } from 'folds';

const appear = keyframes({
  from: { opacity: 0, transform: `translate(-50%, ${toRem(-8)})` },
  to: { opacity: 1, transform: 'translate(-50%, 0)' },
});

/** A pill over the top of the window: it moves nothing and lets clicks through. */
export const SyncStatus = recipe({
  base: {
    position: 'fixed',
    top: toRem(10),
    left: '50%',
    transform: 'translate(-50%, 0)',
    zIndex: 100,
    pointerEvents: 'none',
    display: 'flex',
    alignItems: 'center',
    gap: toRem(8),
    padding: `${toRem(6)} ${toRem(14)}`,
    borderRadius: toRem(999),
    border: '1px solid',
    boxShadow: `0 ${toRem(4)} ${toRem(16)} ${color.Other.Shadow}`,
    fontSize: toRem(13),
    lineHeight: toRem(18),
    fontWeight: config.fontWeight.W500,
    whiteSpace: 'nowrap',
    animation: `${appear} 160ms ease-out`,
    '@media': {
      '(prefers-reduced-motion: reduce)': { animation: 'none' },
    },
  },
  variants: {
    notice: {
      connecting: {
        backgroundColor: color.Surface.Container,
        borderColor: color.SurfaceVariant.ContainerLine,
        color: color.Surface.OnContainer,
      },
      reconnecting: {
        backgroundColor: color.Warning.Container,
        borderColor: color.Warning.ContainerLine,
        color: color.Warning.OnContainer,
      },
      lost: {
        backgroundColor: color.Critical.Container,
        borderColor: color.Critical.ContainerLine,
        color: color.Critical.OnContainer,
      },
    },
  },
});
