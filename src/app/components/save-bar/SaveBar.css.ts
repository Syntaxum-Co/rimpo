import { style } from '@vanilla-extract/css';
import { config } from 'folds';

export const SaveBar = style({
  position: 'sticky',
  bottom: config.space.S400,
  zIndex: 1,
  padding: `${config.space.S200} ${config.space.S200} ${config.space.S200} ${config.space.S400}`,
});
