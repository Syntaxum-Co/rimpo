import { recipe } from '@vanilla-extract/recipes';
import { color, config, toRem } from 'folds';

/** A pill over the top of the window: it moves nothing and lets clicks through. */
export const SyncStatus = recipe({
  base: {
    position: 'fixed',
    top: toRem(10),
    left: 0,
    right: 0,
    width: 'fit-content',
    margin: '0 auto',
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
