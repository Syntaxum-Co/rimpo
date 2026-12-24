import { globalStyle, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import {
  BOTTOM_OVER_KEYBOARD,
  KEYBOARD_SPACE,
  phoneMuted,
  phoneRaised,
} from '../chrome/chrome.css';
import { switchRow } from '../chrome/forms.css';

/*
 * Native create and join screens: a form, then one full-width primary action under it.
 */

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(2),
} as const;

/** The screen's primary action, under the form: 52 dp, mint. */
export const primaryAction = style({
  border: 'none',
  font: 'inherit',
  cursor: 'default',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  minHeight: toRem(52),
  padding: `0 ${toRem(24)}`,
  borderRadius: toRem(26),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  fontSize: toRem(16),
  fontWeight: 650,
  selectors: {
    '&:focus-visible': focusRing,
    '&[aria-disabled="true"]': { opacity: 0.6 },
  },
});

export const actions = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(12),
  padding: `${toRem(16)} ${toRem(16)} ${toRem(8)}`,
});

/** A plain-language failure above the action. */
export const failure = style({
  margin: 0,
  color: color.Critical.Main,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

/* Join preview: the room's face, centered, with the action under it */

export const preview = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(8),
  padding: `${toRem(32)} ${toRem(24)} ${toRem(8)}`,
  textAlign: 'center',
});

export const previewName = style({
  margin: `${toRem(8)} 0 0`,
  fontSize: toRem(22),
  lineHeight: toRem(28),
  fontWeight: 650,
  overflowWrap: 'anywhere',
});

export const previewMeta = style({
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
  overflowWrap: 'anywhere',
});

export const previewTopic = style({
  margin: 0,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-wrap',
});

/* New message: a search field in the app bar over the people list */

export const screen = style({
  position: 'relative',
  flexGrow: 1,
  minWidth: 0,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  boxSizing: 'border-box',
  paddingBottom: KEYBOARD_SPACE,
  backgroundColor: color.Background.Container,
  color: color.Background.OnContainer,
});

/** A 44 dp raised pill in the app bar, like Search's. */
export const searchForm = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(4),
  height: toRem(48),
  margin: `0 ${toRem(8)} 0 ${toRem(2)}`,
  padding: `0 ${toRem(2)} 0 ${toRem(16)}`,
  borderRadius: toRem(22),
  backgroundColor: phoneRaised,
  selectors: {
    '&:focus-within': { boxShadow: `inset 0 0 0 ${toRem(2)} ${color.Primary.Main}` },
  },
});

export const searchInput = style({
  flexGrow: 1,
  minWidth: 0,
  height: '100%',
  padding: 0,
  border: 'none',
  outline: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  fontSize: toRem(16),
  caretColor: color.Primary.Main,
  selectors: {
    '&::placeholder': { color: phoneMuted, opacity: 1 },
    '&::-webkit-search-cancel-button': { appearance: 'none' },
  },
});

/** The directory search in progress, a small spinner just before the clear button. */
export const searchSpinner = style({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(24),
  height: toRem(40),
});

/** A 40 dp clear button inside the pill, with a 48 dp touch target. */
export const searchClear = style({
  position: 'relative',
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(40),
  height: toRem(40),
  padding: 0,
  border: 'none',
  borderRadius: '50%',
  background: 'none',
  color: phoneMuted,
  cursor: 'default',
  selectors: {
    '&::after': { content: '""', position: 'absolute', inset: toRem(-4) },
    '&:focus-visible': { ...focusRing, outlineOffset: toRem(-2) },
  },
});

export const peopleList = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'none',
  paddingBottom: `calc(${toRem(16)} + ${BOTTOM_OVER_KEYBOARD})`,
});

export const peopleLabel = style({
  margin: 0,
  padding: `${toRem(14)} ${toRem(20)} ${toRem(6)}`,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: phoneMuted,
});

/** A typed Matrix ID nobody here knows yet: a mint tile in place of the picture. */
export const addressIcon = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(48),
  height: toRem(48),
  borderRadius: '50%',
  backgroundColor: `color-mix(in srgb, ${color.Primary.Main} 15%, transparent)`,
  color: color.Primary.Main,
});

/** The options under the field (encryption): one quiet row, then the people. */
export const peopleOptions = style({
  flexShrink: 0,
  borderBottom: `${toRem(1)} solid color-mix(in srgb, ${
    color.Background.OnContainer
  } 10%, transparent)`,
  color: phoneMuted,
  fontSize: toRem(14),
});
globalStyle(`${peopleOptions} ${switchRow}`, { minHeight: toRem(52), gap: toRem(12) });

/** "Agent · not encrypted" before an agent's Matrix ID. */
export const agentNote = style({ fontWeight: 600 });
