import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { phoneMuted, phoneRaised, phoneSelectedBg, phoneSelectedOn } from '../chrome/chrome.css';

const ellipsis = {
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
} as const;

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(-2),
} as const;

const resetButton = {
  border: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  cursor: 'default',
  selectors: { '&:focus-visible': focusRing },
} as const;

export const screen = style({
  position: 'relative',
  flexGrow: 1,
  minWidth: 0,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: color.Background.Container,
  color: color.Background.OnContainer,
});

/* The field in the app bar: a 44 dp raised pill, like the tab roots' search pill */

export const form = style({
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

export const input = style({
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
    // The pill brings its own clear button.
    '&::-webkit-search-cancel-button': { appearance: 'none' },
  },
});

/** A 40 dp clear button inside the pill, with a 48 dp touch target. */
export const clear = style({
  ...resetButton,
  position: 'relative',
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(40),
  height: toRem(40),
  borderRadius: '50%',
  color: phoneMuted,
  selectors: {
    ...resetButton.selectors,
    '&::after': { content: '""', position: 'absolute', inset: toRem(-4) },
  },
});

/* Scope: "In #release", from a room's "Search in room" */

export const scopeRow = style({
  flexShrink: 0,
  display: 'flex',
  padding: `${toRem(10)} ${toRem(16)} ${toRem(2)}`,
});

/** The chip looks 34 dp tall; its touch target is 48 dp. */
export const scopeChip = style({
  ...resetButton,
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  maxWidth: '100%',
  height: toRem(34),
  padding: `0 ${toRem(8)} 0 ${toRem(14)}`,
  borderRadius: toRem(17),
  backgroundColor: phoneSelectedBg,
  color: phoneSelectedOn,
  fontSize: toRem(14),
  fontWeight: 600,
  selectors: {
    ...resetButton.selectors,
    '&::after': { content: '""', position: 'absolute', inset: `${toRem(-7)} 0` },
  },
});

export const scopeText = style({ ...ellipsis, minWidth: 0 });

/* List */

export const list = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'none',
  paddingBottom: `calc(${toRem(16)} + var(--phone-bottom))`,
});

export const sectionHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: `${toRem(4)} ${toRem(8)} 0 ${toRem(20)}`,
  fontSize: toRem(14),
});

export const sectionLabel = style({
  margin: 0,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: phoneMuted,
});

export const plainList = style({
  margin: 0,
  padding: 0,
  listStyle: 'none',
});

/** A recent search: clock glyph, then the query. 56 dp. */
export const recentRow = style({
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(16),
  width: '100%',
  minHeight: toRem(56),
  padding: `0 ${toRem(20)}`,
  textAlign: 'left',
  fontSize: toRem(16),
});

export const recentIcon = style({
  display: 'flex',
  flexShrink: 0,
  color: phoneMuted,
});

export const recentText = style({ ...ellipsis, minWidth: 0 });

/* Results: one group per room */

export const group = style({
  paddingTop: toRem(8),
});

export const groupHeader = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(10),
  margin: 0,
  padding: `${toRem(8)} ${toRem(20)} ${toRem(4)}`,
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: 600,
});

export const groupName = style({ ...ellipsis, minWidth: 0 });

/** A result: the sender's avatar, the sender and time, then the snippet. 72 dp. */
export const resultRow = style({
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(14),
  width: '100%',
  minHeight: toRem(72),
  padding: `${toRem(8)} ${toRem(16)}`,
  textAlign: 'left',
});

export const resultText = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(3),
});

export const resultLine = style({
  display: 'flex',
  alignItems: 'baseline',
  gap: toRem(8),
  minWidth: 0,
});

export const sender = style({
  ...ellipsis,
  flexGrow: 1,
  minWidth: 0,
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: 600,
});

export const time = style({
  flexShrink: 0,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  color: phoneMuted,
  fontVariantNumeric: 'tabular-nums',
});

export const snippet = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(5),
  minWidth: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const snippetText = style({ ...ellipsis, minWidth: 0 });

/** The match: mint text on a soft mint tint. */
export const match = style({
  borderRadius: toRem(4),
  padding: `0 ${toRem(1)}`,
  backgroundColor: phoneSelectedBg,
  color: color.Primary.Main,
  fontWeight: 600,
});

export const threadIcon = style({
  display: 'flex',
  flexShrink: 0,
  width: toRem(16),
  height: toRem(16),
});

export const more = style({
  display: 'flex',
  justifyContent: 'center',
  padding: toRem(16),
});
