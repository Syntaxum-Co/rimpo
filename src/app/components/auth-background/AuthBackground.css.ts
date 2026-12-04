import { style } from '@vanilla-extract/css';

export const CELL_SIZE = 32;

export const Root = style({
  position: 'absolute',
  inset: 0,
  overflow: 'hidden',
  pointerEvents: 'none',
  zIndex: 0,
});

export const Masked = style({
  position: 'absolute',
  inset: 0,
});

export const Grid = style({
  position: 'absolute',
  inset: 0,
});

export const Cell = style({
  position: 'absolute',
  width: CELL_SIZE - 1,
  height: CELL_SIZE - 1,
  opacity: 0,
  transitionProperty: 'opacity',
  transitionTimingFunction: 'ease-in-out',
  willChange: 'opacity',
});
