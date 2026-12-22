import { style } from '@vanilla-extract/css';
import { color, config } from 'folds';

export const Directory = style({
  width: '100%',
  maxWidth: 840,
  marginInline: 'auto',
  padding: 'clamp(18px, 5vw, 48px)',
  color: color.Surface.OnContainer,
});
export const Header = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
  gap: config.space.S400,
  marginBottom: config.space.S700,
});
export const Count = style({ fontSize: '1rem', marginBottom: config.space.S300 });
export const List = style({ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 });
export const Row = style({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
  gap: config.space.S300,
  alignItems: 'center',
  minHeight: 76,
  padding: config.space.S300,
  borderRadius: config.radii.R500,
  border: `1px solid ${color.Surface.ContainerLine}`,
  background: color.Surface.Container,
  color: color.Surface.OnContainer,
  textDecoration: 'none',
  selectors: {
    '&:hover': { background: color.Surface.ContainerHover },
    '&:focus-visible': { outline: `2px solid ${color.Primary.Main}` },
  },
});
export const Summary = style({ display: 'grid', gap: 4 });
export const Meta = style({ opacity: 0.78, fontSize: '0.875rem' });
export const Truncate = style({
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
