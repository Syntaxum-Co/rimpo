import { style } from '@vanilla-extract/css';
import { DefaultReset, color, config, toRem } from 'folds';

const muted = `color-mix(in srgb, ${color.SurfaceVariant.OnContainer} 78%, ${color.SurfaceVariant.Container})`;

export const Card = style({
  display: 'flex',
  alignItems: 'flex-start',
  // As wide as a work notice, so that cards in a row line up.
  width: toRem(440),
  maxWidth: '100%',
  boxSizing: 'border-box',
  marginTop: config.space.S100,
  padding: toRem(6),
  borderRadius: config.radii.R400,
  border: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
  '@media': { '(pointer: coarse)': { padding: `${toRem(2)} ${toRem(6)} ${toRem(2)} 0` } },
});

export const Body = style([
  DefaultReset,
  {
    flexGrow: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: toRem(4),
    padding: `${toRem(5)} ${toRem(8)}`,
    borderRadius: config.radii.R300,
    color: 'inherit',
    textAlign: 'left',
    '@media': { '(pointer: coarse)': { padding: `${toRem(12)} ${toRem(8)} ${toRem(10)} 0` } },
    selectors: {
      'button&': { cursor: 'pointer' },
      'button&:hover': { backgroundColor: color.SurfaceVariant.ContainerHover },
      'button&:focus-visible': {
        outline: `${config.borderWidth.B600} solid ${color.Other.FocusRing}`,
      },
    },
  },
]);

export const Title = style({
  fontSize: toRem(15),
  lineHeight: toRem(22),
  fontWeight: config.fontWeight.W600,
  overflowWrap: 'anywhere',
});

export const TitleDone = style({ color: muted, textDecoration: 'line-through' });

export const Facts = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: toRem(14),
  rowGap: toRem(4),
  fontSize: toRem(13),
  lineHeight: toRem(20),
  color: muted,
});

export const Fact = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: toRem(6),
  minWidth: 0,
  maxWidth: '100%',
  overflowWrap: 'anywhere',
});

export const Overdue = style({
  color: color.Critical.Main,
  fontWeight: config.fontWeight.W600,
});

export const Failed = style({
  color: color.Critical.Main,
  fontSize: toRem(13),
  lineHeight: toRem(18),
});
