import { style, styleVariants } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { duration, easing, MOTION_OK } from '../../styles/Motion.css';

const muted = `color-mix(in srgb, ${color.Surface.OnContainer} 72%, ${color.Surface.Container})`;

const reset = {
  border: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  textAlign: 'left',
} as const;

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(-2),
} as const;

/** Horizontal room around the text; rows bleed half of it so their hover sits outside. */
export const body = styleVariants({
  desktop: { fontSize: toRem(14), lineHeight: toRem(20), vars: { '--edge': toRem(16) } },
  phone: { fontSize: toRem(15), lineHeight: toRem(21), vars: { '--edge': toRem(24) } },
});

export const section = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(6),
  padding: `${toRem(12)} var(--edge)`,
  selectors: { '& + &': { borderTop: `${toRem(1)} solid ${color.Surface.ContainerLine}` } },
});

export const sectionHead = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: toRem(12),
  minHeight: toRem(32),
});

export const heading = style({ margin: 0, fontSize: 'inherit', fontWeight: 600 });

export const count = style({ color: muted, fontVariantNumeric: 'tabular-nums' });

export const textButton = style({
  ...reset,
  flexShrink: 0,
  minHeight: toRem(32),
  margin: `0 ${toRem(-8)}`,
  padding: `0 ${toRem(8)}`,
  borderRadius: toRem(8),
  color: color.Primary.Main,
  fontWeight: 600,
  cursor: 'pointer',
  selectors: {
    '&:hover': { backgroundColor: color.Surface.ContainerHover },
    '&:focus-visible': focusRing,
    [`${body.phone} &`]: { minHeight: toRem(48), cursor: 'default' },
  },
});

export const list = style({ listStyle: 'none', margin: 0, padding: 0 });

export const row = style({
  ...reset,
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  width: `calc(100% + ${toRem(16)})`,
  minHeight: toRem(44),
  margin: `0 ${toRem(-8)}`,
  // The indent shows which space a place is in.
  padding: `${toRem(4)} ${toRem(8)} ${toRem(4)} calc(${toRem(8)} + var(--indent, 0) * ${toRem(
    20
  )})`,
  borderRadius: toRem(8),
  selectors: {
    [`${body.phone} &`]: { minHeight: toRem(56) },
    'button&': { cursor: 'pointer' },
    [`${body.phone} button&`]: { cursor: 'default' },
    'button&:hover': { backgroundColor: color.Surface.ContainerHover },
    'button&:focus-visible': focusRing,
  },
});

export const box = style({
  boxSizing: 'border-box',
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(20),
  height: toRem(20),
  borderRadius: toRem(6),
  border: `${toRem(1.5)} solid ${muted}`,
  color: 'transparent',
  '@media': {
    [MOTION_OK]: {
      transition: `background-color ${duration.Fast} ${easing.Standard}, border-color ${duration.Fast} ${easing.Standard}`,
    },
  },
  selectors: {
    '[aria-checked="true"] > &': {
      borderColor: color.Primary.Main,
      backgroundColor: color.Primary.Main,
      color: color.Primary.OnMain,
    },
  },
});

export const glyph = style({ display: 'flex', flexShrink: 0, color: muted });

export const rowText = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
});

export const rowName = style({
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
  fontWeight: 500,
});

export const note = style({
  margin: 0,
  color: muted,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  overflowWrap: 'anywhere',
});

export const failed = style({ color: color.Critical.Main });
export const succeeded = style({ color: color.Primary.Main });

export const mark = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  width: toRem(20),
});

export const facts = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(6),
  margin: 0,
  paddingLeft: toRem(18),
});

export const status = style({
  margin: 0,
  fontWeight: 600,
  outline: 'none',
  fontVariantNumeric: 'tabular-nums',
  overflowWrap: 'anywhere',
});

export const track = style({
  overflow: 'hidden',
  height: toRem(4),
  margin: `${toRem(6)} 0`,
  borderRadius: toRem(2),
  backgroundColor: color.SurfaceVariant.Container,
});

export const bar = style({
  height: '100%',
  borderRadius: 'inherit',
  backgroundColor: color.Primary.Main,
  transformOrigin: 'left',
  '@media': { [MOTION_OK]: { transition: `transform ${duration.Slow} ${easing.Standard}` } },
});

export const loading = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  padding: `${toRem(24)} var(--edge)`,
});

/* Desktop dialog: the title and the action stay put while the places scroll. */

export const dialog = style({
  display: 'flex',
  flexDirection: 'column',
  width: toRem(520),
  maxWidth: `calc(100vw - ${toRem(32)})`,
  maxHeight: `min(${toRem(720)}, calc(100vh - ${toRem(48)}))`,
});

export const scroll = style({ flexGrow: 1, minHeight: 0, overflowY: 'auto' });

export const dialogActions = style({
  flexShrink: 0,
  display: 'flex',
  justifyContent: 'flex-end',
  gap: toRem(8),
  padding: toRem(16),
  borderTop: `${toRem(1)} solid ${color.Surface.ContainerLine}`,
});

/* Phone sheet: its action stays in reach at the bottom. */

export const sheetActions = style({
  position: 'sticky',
  // Over the sheet body's own bottom padding.
  bottom: toRem(-8),
  zIndex: 1,
  display: 'flex',
  justifyContent: 'flex-end',
  // Where both don't fit, the action goes above Cancel.
  flexWrap: 'wrap-reverse',
  gap: toRem(8),
  padding: `${toRem(8)} ${toRem(24)} ${toRem(12)}`,
  backgroundColor: color.Surface.Container,
  borderTop: `${toRem(1)} solid ${color.Surface.ContainerLine}`,
});
export const sheetAction = style({ selectors: { '&:disabled': { opacity: 0.5 } } });
/** The phone's own rows and fields already carry their side padding. */
export const sheetFields = style({ margin: `0 calc(-1 * ${toRem(16)})` });
