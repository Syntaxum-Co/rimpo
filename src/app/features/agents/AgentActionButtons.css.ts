import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

export const actions = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S200,
  marginTop: config.space.S200,
  maxWidth: toRem(520),
});

export const row = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: config.space.S200,
});

// Phones: 40 dp tall buttons in a 48 dp row, as Material buttons.
export const phoneButton = style({
  minHeight: toRem(40),
  paddingLeft: toRem(16),
  paddingRight: toRem(16),
  borderRadius: toRem(20),
});

export const form = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: config.space.S200,
});

// The field takes its own line; Send and Cancel sit together under it.
export const field = style({
  flex: '1 1 100%',
  minWidth: 0,
});

export const status = style({
  color: color.SurfaceVariant.OnContainer,
});

export const error = style({
  color: color.Critical.Main,
});
