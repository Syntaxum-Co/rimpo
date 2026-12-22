import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

export const surface = style({
  // Clear of the sender's name when it starts with a box.
  marginTop: config.space.S100,
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S200,
  maxWidth: toRem(520),
  minWidth: 0,
});

// As wide as the message allows, whatever is inside.
export const surfaceWide = style({ width: toRem(520), maxWidth: '100%' });

export const card = style({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  padding: `${config.space.S300} ${config.space.S400}`,
  borderRadius: config.radii.R400,
  border: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
});

export const column = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S200,
  minWidth: 0,
});

// Rows wrap on narrow screens instead of squeezing their children.
export const row = style({
  display: 'flex',
  flexWrap: 'wrap',
  columnGap: config.space.S200,
  rowGap: config.space.S100,
  minWidth: 0,
});

export const list = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S100,
  minWidth: 0,
  margin: 0,
  padding: 0,
  listStyle: 'none',
});

export const listHorizontal = style({
  flexDirection: 'row',
  flexWrap: 'wrap',
  gap: config.space.S200,
});

export const item = style({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
});

export const text = style({
  minWidth: 0,
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
});

export const caption = style({
  color: color.SurfaceVariant.OnContainer,
  opacity: 0.8,
});

export const icon = style({
  flexShrink: 0,
  alignSelf: 'center',
});

export const divider = style({
  alignSelf: 'stretch',
  flexShrink: 0,
  margin: 0,
  border: 'none',
  backgroundColor: color.SurfaceVariant.ContainerLine,
  height: config.borderWidth.B300,
});

export const dividerVertical = style({
  height: 'auto',
  width: config.borderWidth.B300,
});

// Phones: 40 dp tall buttons, as Material buttons.
export const phoneButton = style({
  minHeight: toRem(40),
  paddingLeft: toRem(16),
  paddingRight: toRem(16),
  borderRadius: toRem(20),
});

export const buttonContent = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: config.space.S100,
});

export const status = style({
  color: color.SurfaceVariant.OnContainer,
});

export const error = style({
  color: color.Critical.Main,
});
