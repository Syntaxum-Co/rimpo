import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { rimpoSidebar } from '../../../../colors.css';

const FIELD_HEIGHT = toRem(56);

/** The whole screen: no card, the keyboard shrinks it and the form area scrolls. */
export const screen = style({
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  overflowY: 'auto',
  overscrollBehavior: 'none',
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
});

/** Brand petrol, also behind the status bar: it grows by the top inset. */
export const panel = style({
  flex: '0 1 45%',
  minHeight: `calc(${toRem(140)} + var(--phone-top, 0px))`,
  boxSizing: 'border-box',
  paddingTop: 'var(--phone-top, 0px)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: toRem(8),
  backgroundColor: rimpoSidebar,
  color: '#F4F8F6',
});

export const appIcon = style({
  width: toRem(64),
  height: toRem(64),
  borderRadius: toRem(16),
  display: 'block',
  boxShadow: `0 0 0 ${toRem(1)} rgba(244, 248, 246, 0.14), 0 ${toRem(4)} ${toRem(
    16
  )} rgba(0, 0, 0, 0.28)`,
});

export const wordmark = style({
  margin: 0,
  fontSize: toRem(24),
  lineHeight: toRem(32),
  fontWeight: 600,
  letterSpacing: toRem(0.2),
});

export const tagline = style({
  margin: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: '#9FB5BC',
});

export const form = style({
  flex: '1 0 auto',
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(16),
  padding: `${toRem(24)} ${toRem(20)}`,
  paddingBottom: `calc(${toRem(24)} + var(--phone-bottom, 0px))`,
});

export const fieldWrap = style({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
});

/** Outlined field: the label sits on the outline, like a Material outlined text field. */
export const fieldLabel = style({
  position: 'absolute',
  top: toRem(-9),
  left: toRem(12),
  padding: `0 ${toRem(4)}`,
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  fontSize: toRem(12),
  lineHeight: toRem(18),
  fontWeight: 500,
  pointerEvents: 'none',
});

export const fieldInput = style({
  boxSizing: 'border-box',
  width: '100%',
  height: FIELD_HEIGHT,
  padding: `0 ${toRem(16)}`,
  font: 'inherit',
  fontSize: toRem(16),
  color: color.Surface.OnContainer,
  backgroundColor: 'transparent',
  border: `${toRem(1)} solid ${color.SurfaceVariant.ContainerLine}`,
  borderRadius: toRem(8),
  outline: 'none',
  selectors: {
    '&:focus': {
      borderColor: color.Primary.Main,
      boxShadow: `inset 0 0 0 ${toRem(1)} ${color.Primary.Main}`,
    },
    '&::placeholder': { color: color.SurfaceVariant.OnContainer, opacity: 0.7 },
  },
});

/** The server fixed by the configuration, shown as text. */
export const serverRow = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: toRem(12),
  minHeight: toRem(48),
  padding: `0 ${toRem(16)}`,
  border: `${toRem(1)} solid ${color.SurfaceVariant.ContainerLine}`,
  borderRadius: toRem(8),
  fontSize: toRem(14),
  overflowWrap: 'anywhere',
});

export const changeAction = style({
  flexShrink: 0,
  minHeight: toRem(48),
  padding: `0 ${toRem(4)}`,
  border: 'none',
  background: 'none',
  font: 'inherit',
  fontWeight: 500,
  color: color.Primary.Main,
  selectors: {
    '&:focus-visible': {
      outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(-2),
    },
  },
});

export const hint = style({
  margin: 0,
  textAlign: 'center',
  fontSize: toRem(12),
  lineHeight: toRem(16),
  color: color.SurfaceVariant.OnContainer,
});

export const body = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S400,
});
