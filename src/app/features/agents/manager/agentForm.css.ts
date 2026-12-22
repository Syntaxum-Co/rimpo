import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';

/** The open agent's name, Save and what went wrong with it, in reach however long the form is. */
export const bar = style({
  position: 'sticky',
  top: 0,
  zIndex: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(8),
  padding: `${toRem(8)} 0`,
  backgroundColor: color.Surface.Container,
});

export const barRow = style({ display: 'flex', alignItems: 'center', gap: toRem(8) });

export const note = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  opacity: 0.75,
});

export const problem = style({ color: color.Critical.Main });

/** What went wrong with a save, above the form. */
export const alert = style({
  margin: 0,
  padding: `${toRem(10)} ${toRem(14)}`,
  borderRadius: toRem(8),
  backgroundColor: color.Critical.Container,
  color: color.Critical.OnContainer,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const offTag = style({
  flexShrink: 0,
  padding: `0 ${toRem(6)}`,
  borderRadius: toRem(4),
  fontSize: toRem(11),
  lineHeight: toRem(16),
  fontWeight: 600,
  backgroundColor: color.SurfaceVariant.ContainerActive,
  color: color.SurfaceVariant.OnContainer,
});

export const linkButton = style({
  alignSelf: 'flex-start',
  padding: 0,
  border: 'none',
  background: 'none',
  font: 'inherit',
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: 600,
  color: color.Primary.Main,
  cursor: 'pointer',
  selectors: {
    '&:hover': { textDecoration: 'underline' },
    '&:focus-visible': {
      outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(2),
      borderRadius: toRem(4),
    },
  },
});

export const nameLine = style({ display: 'inline-flex', alignItems: 'center', gap: toRem(8) });

export const requests = style({
  margin: 0,
  padding: 0,
  listStyle: 'none',
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const request = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  columnGap: toRem(12),
  padding: `${toRem(8)} 0`,
  selectors: { '& + &': { borderTop: `1px solid ${color.SurfaceVariant.ContainerLine}` } },
});
