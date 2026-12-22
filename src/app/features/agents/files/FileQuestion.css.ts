import { style } from '@vanilla-extract/css';
import { config, toRem } from 'folds';

/** Under the quoted file, on the same edge: past the button that cancels the reply. */
export const line = style({
  padding: `${config.space.S100} ${config.space.S300} 0`,
  paddingLeft: `calc(${config.space.S300} + ${toRem(24)} + ${config.space.S300})`,
});

export const agents = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: config.space.S200,
  '@media': {
    // Room for the 48 dp each button takes on a phone.
    '(pointer: coarse)': { rowGap: toRem(16), paddingBottom: config.space.S200 },
  },
});

export const agent = style({
  maxWidth: '100%',
  '@media': {
    '(pointer: coarse)': {
      minHeight: toRem(32),
      paddingLeft: config.space.S300,
      paddingRight: config.space.S300,
    },
  },
});
