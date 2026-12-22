import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

/** Cards that follow each other read as one group: no gap, a hairline between the rows. */
export const GroupedCard = style({
  padding: `${toRem(14)} ${config.space.S400}`,
  selectors: {
    '& + &': {
      marginTop: `calc(-1 * ${config.space.S100})`,
      borderTop: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
    },
  },
});
