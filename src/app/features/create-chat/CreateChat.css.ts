import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

export const Row = style({
  width: '100%',
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
  alignItems: 'center',
  gap: toRem(12),
  padding: `${toRem(8)} ${toRem(12)}`,
  border: 'none',
  borderRadius: toRem(8),
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  textAlign: 'start',
  cursor: 'pointer',
  selectors: {
    '&:hover': { backgroundColor: color.Surface.ContainerHover },
    '&[aria-selected=true]': { backgroundColor: color.Surface.ContainerActive },
    '&[aria-disabled=true]': { cursor: 'default', opacity: config.opacity.Disabled },
  },
});

export const List = style({
  listStyle: 'none',
  margin: `0 ${toRem(-12)}`,
  padding: 0,
});

export const Meta = style({
  fontSize: toRem(12),
  lineHeight: toRem(18),
  opacity: 0.72,
});

/** For a typed address nobody here knows, which has no picture. */
export const AddressIcon = style({
  width: '100%',
  height: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
});
