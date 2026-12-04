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
  height: toRem(44),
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

/** A 40 dp clear button inside the pill. */
export const clear = style({
  ...resetButton,
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(40),
  height: toRem(40),
  borderRadius: '50%',
  color: phoneMuted,
});

/* Scope: "In #release", from a room's "Search in room" */

export const scopeRow = style({
  flexShrink: 0,
  display: 'flex',
  padding: `${toRem(10)} ${toRem(16)} ${toRem(2)}`,
});

export const scopeChip = style({
  ...resetButton,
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
});

export const scopeText = style({ ...ellipsis, minWidth: 0 });

/* List */

export const list = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  paddingBottom: `calc(${toRem(16)} + var(--phone-bottom))`,
});

export const sectionHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: `${toRem(8)} ${toRem(8)} 0 ${toRem(20)}`,
});

export const sectionLabel = style({
  margin: 0,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: phoneMuted,
});

export const textButton = style({
  ...resetButton,
  height: toRem(40),
  padding: `0 ${toRem(12)}`,
  borderRadius: toRem(10),
  color: color.Primary.Main,
  fontSize: toRem(14),
  fontWeight: 600,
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
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: 650,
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
  fontSize: toRem(15),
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

/* Start, empty and failed states */

export const empty = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(6),
  padding: `${toRem(56)} ${toRem(32)} ${toRem(24)}`,
  textAlign: 'center',
});

export const emptyIcon = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(56),
  height: toRem(56),
  marginBottom: toRem(10),
  borderRadius: toRem(16),
  backgroundColor: phoneRaised,
  color: color.Primary.Main,
});

export const emptyTitle = style({
  margin: 0,
  maxWidth: '100%',
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: 600,
  overflowWrap: 'anywhere',
});

export const emptyText = style({
  maxWidth: toRem(280),
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const notice = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  margin: `${toRem(12)} ${toRem(16)}`,
  padding: `${toRem(8)} ${toRem(8)} ${toRem(8)} ${toRem(14)}`,
  borderRadius: toRem(12),
  backgroundColor: phoneRaised,
  fontSize: toRem(13.5),
  lineHeight: toRem(19),
});

export const noticeText = style({ flexGrow: 1, minWidth: 0 });

export const skeletonRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(14),
  height: toRem(72),
  padding: `0 ${toRem(16)}`,
});

export const skeletonAvatar = style({
  flexShrink: 0,
  width: toRem(36),
  height: toRem(36),
  borderRadius: '50%',
  backgroundColor: phoneRaised,
});

export const skeletonText = style({
  flexGrow: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(8),
});

export const skeletonLine = style({
  width: '48%',
  height: toRem(12),
  borderRadius: toRem(6),
  backgroundColor: phoneRaised,
});

export const skeletonLineLong = style([skeletonLine, { width: '86%' }]);
