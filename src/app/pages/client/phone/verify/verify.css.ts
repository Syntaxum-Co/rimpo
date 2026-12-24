import { keyframes, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import {
  BOTTOM_OVER_KEYBOARD,
  KEYBOARD_SPACE,
  phoneFieldLine,
  phoneMuted,
  phoneRaised,
} from '../chrome/chrome.css';

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(2),
} as const;

const resetButton = {
  border: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  cursor: 'default',
  selectors: { '&:focus-visible': focusRing },
} as const;

/* Screen */

export const screen = style({
  flexGrow: 1,
  minWidth: 0,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  boxSizing: 'border-box',
  paddingBottom: KEYBOARD_SPACE,
});

export const body = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(16),
  padding: `${toRem(24)} ${toRem(16)} calc(${toRem(16)} + ${BOTTOM_OVER_KEYBOARD})`,
});

export const heading = style({
  margin: 0,
  fontSize: toRem(22),
  lineHeight: toRem(28),
  fontWeight: 650,
  letterSpacing: '-0.015em',
});

export const text = style({
  margin: 0,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  color: phoneMuted,
});

export const actions = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(8),
  marginTop: toRem(8),
});

/** The incoming verification sheet's content: the screen's column, without its scrolling. */
export const sheetBody = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(16),
  padding: `${toRem(8)} ${toRem(16)} ${toRem(16)}`,
});

/** Pushes what follows (the skip action) to the bottom of the screen. */
export const spacer = style({
  flexGrow: 1,
});

/* Buttons: 52 dp, fully rounded, like the sign-in's Continue. */

const button = {
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: toRem(8),
  width: '100%',
  minHeight: toRem(52),
  padding: `0 ${toRem(20)}`,
  borderRadius: toRem(26),
  fontSize: toRem(16),
  lineHeight: toRem(24),
  fontWeight: 650,
  selectors: {
    ...resetButton.selectors,
    '&[aria-disabled="true"]': { opacity: 0.6 },
  },
} as const;

export const primaryButton = style({
  ...button,
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
});

export const outlinedButton = style({
  ...button,
  border: `${toRem(1.5)} solid ${phoneFieldLine}`,
  color: color.Primary.Main,
});

export const textButton = style({
  ...button,
  color: color.Primary.Main,
});

/* Waiting line */

const spin = keyframes({ to: { transform: 'rotate(360deg)' } });

export const waiting = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const spinner = style({
  flexShrink: 0,
  width: toRem(20),
  height: toRem(20),
  borderRadius: '50%',
  border: `${toRem(2)} solid ${color.Surface.ContainerLine}`,
  borderTopColor: color.Primary.Main,
  animation: `${spin} 800ms linear infinite`,
  '@media': { '(prefers-reduced-motion: reduce)': { animationDuration: '2400ms' } },
});

/* Emoji comparison: 4 columns, the emoji over its name. */

export const emojiGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(4, 1fr)',
  gap: `${toRem(16)} ${toRem(4)}`,
  margin: 0,
  padding: `${toRem(16)} ${toRem(8)}`,
  listStyle: 'none',
  borderRadius: toRem(14),
  backgroundColor: phoneRaised,
});

export const emojiItem = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(4),
  minWidth: 0,
  textAlign: 'center',
});

export const emojiGlyph = style({
  fontSize: toRem(32),
  lineHeight: toRem(40),
});

export const emojiName = style({
  fontSize: toRem(12),
  lineHeight: toRem(16),
  opacity: 0.72,
  overflowWrap: 'anywhere',
});

/* Recovery key field */

export const form = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(16),
});

export const field = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(6),
});

export const fieldLabel = style({
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 500,
  opacity: 0.72,
});

export const fieldInput = style({
  height: toRem(56),
  padding: `0 ${toRem(16)}`,
  borderRadius: toRem(14),
  border: `${toRem(1.5)} solid ${phoneFieldLine}`,
  background: 'none',
  color: 'inherit',
  fontFamily: 'var(--font-mono)',
  fontSize: toRem(16),
  outline: 'none',
  selectors: {
    '&:focus': {
      borderColor: color.Primary.Main,
      boxShadow: `inset 0 0 0 ${toRem(1)} ${color.Primary.Main}`,
    },
    '&[aria-invalid="true"]': {
      borderColor: color.Critical.Main,
      boxShadow: `inset 0 0 0 ${toRem(1)} ${color.Critical.Main}`,
    },
  },
});

export const error = style({
  margin: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: color.Critical.Main,
});

/* The existing setup flow (folds components), on the phone surface */

export const setup = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(16),
});

/* Skip confirmation sheet */

export const confirm = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(16),
  padding: `0 ${toRem(16)} ${toRem(16)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const confirmActions = style({
  display: 'flex',
  justifyContent: 'flex-end',
  gap: toRem(8),
});

export { sheetActionButton as flatButton } from '../chrome/chrome.css';

/* Banner on the conversation list */

export const banner = style({
  ...resetButton,
  position: 'relative',
  overflow: 'hidden',
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  width: '100%',
  minHeight: toRem(48),
  padding: `${toRem(8)} ${toRem(8)} ${toRem(8)} ${toRem(16)}`,
  borderBottom: `${toRem(1)} solid ${color.Surface.ContainerLine}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  textAlign: 'start',
  selectors: {
    '&:focus-visible': { ...focusRing, outlineOffset: toRem(-2) },
  },
});

export const bannerIcon = style({
  flexShrink: 0,
  color: color.Warning.Main,
});

export const bannerText = style({
  flexGrow: 1,
  minWidth: 0,
});

export const bannerChevron = style({
  flexShrink: 0,
  opacity: 0.56,
});
