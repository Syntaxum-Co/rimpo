import { style, styleVariants } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

export const card = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S100,
  // One width, so that notices in a row line up.
  width: toRem(440),
  maxWidth: '100%',
  padding: `${config.space.S200} ${config.space.S300}`,
  borderRadius: config.radii.R400,
  border: `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`,
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
});

export const below = style({
  marginTop: config.space.S100,
});

export const line = style({
  minWidth: 0,
  overflowWrap: 'anywhere',
});

export const muted = style({
  color: `color-mix(in srgb, ${color.SurfaceVariant.OnContainer} 78%, ${color.SurfaceVariant.Container})`,
});

export const status = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: config.space.S100,
  verticalAlign: 'bottom',
  fontWeight: 600,
});

export const icon = styleVariants({
  neutral: { flexShrink: 0 },
  good: { flexShrink: 0, color: color.Success.Main },
  bad: { flexShrink: 0, color: color.Critical.Main },
  active: { flexShrink: 0, color: color.Warning.Main },
  done: { flexShrink: 0, color: color.Primary.Main },
});

export const title = style({
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  overflowWrap: 'anywhere',
  fontWeight: 600,
});

/** An event's title has no other place where it can be read whole. */
export const eventTitle = style({ fontWeight: 600 });

/** What an event says about itself: names on the left, as wide as the longest needs. */
export const facts = style({
  display: 'grid',
  gridTemplateColumns: 'fit-content(45%) minmax(0, 1fr)',
  columnGap: config.space.S300,
  rowGap: toRem(2),
  margin: `${toRem(2)} 0`,
  overflowWrap: 'anywhere',
});

export const factValue = style({ margin: 0, minWidth: 0 });

/** Kept whole where the line allows it. */
export const fact = style({
  display: 'inline-block',
  maxWidth: '100%',
});

export const labels = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: config.space.S100,
  minWidth: 0,
});

export const label = style({
  minWidth: 0,
  padding: `0 ${config.space.S200}`,
  borderRadius: config.radii.Pill,
  backgroundColor: color.SurfaceVariant.ContainerActive,
  overflowWrap: 'anywhere',
});

export const open = style({
  display: 'inline-flex',
  alignItems: 'center',
  alignSelf: 'flex-start',
  gap: config.space.S100,
  minHeight: toRem(24),
  maxWidth: '100%',
  color: color.Primary.Main,
  selectors: {
    '&:hover': { textDecoration: 'underline' },
    '&:focus-visible': {
      outline: `${config.borderWidth.B600} solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(2),
      borderRadius: config.radii.R300,
    },
  },
});
