import { globalStyle, style, styleVariants } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { listRow, listRowContent } from '../chrome/chrome.css';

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

/* Screen */

export const screen = style({
  position: 'relative',
  flexGrow: 1,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
});

/* Top app bar: space switcher and own avatar */

export const switcherButton = style({
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  maxWidth: '100%',
  height: toRem(48),
  // The bar's heading pads its first child by 12 dp; the button takes 8 of it as tap area.
  margin: `0 0 0 ${toRem(-8)}`,
  padding: `0 ${toRem(8)}`,
  borderRadius: toRem(8),
  fontSize: toRem(18),
  lineHeight: toRem(24),
  fontWeight: 500,
});

export const switcherName = style({
  ...ellipsis,
  minWidth: 0,
});

export const switcherChevron = style({
  flexShrink: 0,
  opacity: 0.72,
});

export const ownAvatarButton = style({
  ...resetButton,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  width: toRem(48),
  height: toRem(48),
  padding: 0,
  borderRadius: '50%',
});

/* Avatars */

export const avatarShape = styleVariants({
  circle: { borderRadius: '50%' },
  // 12 dp on 48 dp list avatars, 8 dp on the 32 dp bar and sheet avatars.
  square: { borderRadius: '25%' },
});

export const entryIcon = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  height: '100%',
  backgroundColor: color.Secondary.Container,
  color: color.Secondary.OnContainer,
});

/* Filter chips */

export const chips = style({
  flexShrink: 0,
  display: 'flex',
  gap: toRem(8),
  padding: `${toRem(8)} ${toRem(16)}`,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  selectors: { '&::-webkit-scrollbar': { display: 'none' } },
});

export const chip = style({
  ...resetButton,
  flexShrink: 0,
  height: toRem(32),
  padding: `0 ${toRem(16)}`,
  borderRadius: toRem(8),
  border: `${toRem(1)} solid ${color.Surface.ContainerLine}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: 500,
  selectors: {
    ...resetButton.selectors,
    '&[aria-pressed="true"]': {
      backgroundColor: color.Primary.Container,
      color: color.Primary.OnContainer,
      borderColor: 'transparent',
    },
  },
});

/* List */

export const list = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  // Room for the FAB over the last row.
  paddingBottom: toRem(88),
});

/** The virtualized rows' sizer; each row sits in an absolutely positioned tile. */
export const virtualList = style({
  position: 'relative',
  width: '100%',
});

export const rowTile = style({});

// Every row but the last keeps its divider: a virtual tile holds one row, which the chrome's
// `:last-child` rule would otherwise treat as the end of the list.
globalStyle(`${rowTile}:not(:last-child) ${listRow} ${listRowContent}`, {
  borderBottomColor: color.Surface.ContainerLine,
});

export const empty = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: toRem(16),
  padding: `${toRem(24)} ${toRem(16)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const textButton = style({
  ...resetButton,
  height: toRem(40),
  padding: `0 ${toRem(16)}`,
  borderRadius: toRem(8),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  fontSize: toRem(14),
  fontWeight: 500,
});

/* Conversation row */

export const rowName = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  minWidth: 0,
});

export const rowNameText = style({
  ...ellipsis,
  minWidth: 0,
  fontWeight: 400,
});

export const rowNameUnread = style({
  fontWeight: 500,
});

export const aiTag = style({
  flexShrink: 0,
  padding: `0 ${toRem(4)}`,
  borderRadius: toRem(4),
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
  fontSize: toRem(10),
  lineHeight: toRem(16),
  fontWeight: 600,
});

export const rowMeta = style({
  alignSelf: 'stretch',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-end',
  justifyContent: 'center',
  gap: toRem(4),
  minWidth: toRem(24),
});

export const rowTime = style({
  fontSize: toRem(12),
  lineHeight: toRem(16),
  opacity: 0.72,
  fontVariantNumeric: 'tabular-nums',
});

export const rowTimeUnread = style({
  color: color.Primary.Main,
  opacity: 1,
  fontWeight: 500,
});

export const rowIndicators = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(4),
  minHeight: toRem(20),
});

export const badge = style({
  minWidth: toRem(20),
  height: toRem(20),
  padding: `0 ${toRem(6)}`,
  borderRadius: toRem(10),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  fontSize: toRem(12),
  lineHeight: 1,
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
});

export const mutedIcon = style({
  opacity: 0.56,
});

/* Sheets */

export const sheetSection = style({
  padding: `${toRem(8)} ${toRem(24)} ${toRem(4)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: 500,
  opacity: 0.72,
});

export const sheetDivider = style({
  height: toRem(1),
  margin: `${toRem(8)} 0`,
  backgroundColor: color.Surface.ContainerLine,
});

export const sheetIcon = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(32),
  height: toRem(32),
  opacity: 0.8,
});

export const sheetAction = style({
  color: color.Primary.Main,
});

export const sheetCritical = style({
  color: color.Critical.Main,
});

export const check = style({
  color: color.Primary.Main,
});

export const confirm = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(16),
  padding: `0 ${toRem(24)} ${toRem(16)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const confirmActions = style({
  display: 'flex',
  justifyContent: 'flex-end',
  gap: toRem(8),
});

export const flatButton = style({
  ...resetButton,
  height: toRem(40),
  padding: `0 ${toRem(16)}`,
  borderRadius: toRem(8),
  fontSize: toRem(14),
  fontWeight: 500,
  color: color.Primary.Main,
});

export const criticalButton = style({
  ...resetButton,
  height: toRem(40),
  padding: `0 ${toRem(16)}`,
  borderRadius: toRem(8),
  fontSize: toRem(14),
  fontWeight: 500,
  backgroundColor: color.Critical.Main,
  color: color.Critical.OnMain,
});

export const error = style({
  color: color.Critical.Main,
});

/* Join a room */

export const form = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(16),
  padding: `${toRem(4)} ${toRem(24)} ${toRem(16)}`,
});

export const field = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(6),
  fontSize: toRem(12),
  lineHeight: toRem(16),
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
  borderRadius: toRem(8),
  border: `${toRem(1)} solid ${color.Surface.OnContainer}`,
  background: 'none',
  color: 'inherit',
  font: 'inherit',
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
    '&::placeholder': { color: 'inherit', opacity: 0.48 },
  },
});

export const fullButton = style({
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  height: toRem(48),
  borderRadius: toRem(8),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  fontSize: toRem(16),
  fontWeight: 500,
});
