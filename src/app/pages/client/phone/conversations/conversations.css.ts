import { globalStyle, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { duration, easing } from '../../../../styles/Motion.css';
import { rimpoAccent, rimpoSidebar } from '../../../../../colors.css';
import {
  listRow,
  listRowContent,
  listRowSubtitle,
  phoneFieldLine,
  phoneMuted,
  phoneRaised,
  phoneSelectedBg,
  phoneSelectedOn,
  phoneTabRootList,
  sheetActionButton,
} from '../chrome/chrome.css';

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
  minWidth: 0,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: color.Background.Container,
  color: color.Background.OnContainer,
});

/* Large header: workspace mark and own avatar */

/** The workspace's 36 dp petrol tile, mint initial or icon, in both themes. */
export const workspaceMark = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(36),
  height: toRem(36),
  borderRadius: toRem(11),
  overflow: 'hidden',
  backgroundColor: rimpoSidebar,
  color: color.Primary.Main,
  boxShadow: `inset 0 0 0 ${toRem(1)} color-mix(in srgb, ${color.Primary.Main} 25%, transparent)`,
  fontSize: toRem(15),
  fontWeight: 700,
});

export const workspaceMarkImage = style({
  width: '100%',
  height: '100%',
  objectFit: 'cover',
});

export const ownAvatarButton = style({
  ...resetButton,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  width: toRem(48),
  height: toRem(48),
  // A 48 dp target around the 32 dp avatar, flush with the header's edge.
  marginRight: toRem(-8),
  padding: 0,
  borderRadius: '50%',
});

/* Avatars */

export const entryIcon = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  height: '100%',
  backgroundColor: color.Secondary.Container,
  color: color.Secondary.OnContainer,
});

/* Filter chips: 34 dp, fully rounded, filled; the selected one takes a mint tint */

export const chips = style({
  flexShrink: 0,
  display: 'flex',
  gap: toRem(8),
  padding: `${toRem(12)} ${toRem(16)} ${toRem(7)}`,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  selectors: { '&::-webkit-scrollbar': { display: 'none' } },
});

export const chip = style({
  ...resetButton,
  position: 'relative',
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  height: toRem(34),
  padding: `0 ${toRem(14)}`,
  borderRadius: toRem(17),
  backgroundColor: phoneRaised,
  color: color.Background.OnContainer,
  fontSize: toRem(13.5),
  lineHeight: toRem(18),
  fontWeight: 550,
  whiteSpace: 'nowrap',
  transition: `background-color ${duration.Fast} ${easing.Standard}, color ${duration.Fast} ${easing.Standard}`,
  selectors: {
    ...resetButton.selectors,
    // A 34 dp pill that takes taps over 48 dp.
    '&::after': { content: '""', position: 'absolute', inset: `${toRem(-7)} 0` },
    '&[aria-pressed="true"]': {
      backgroundColor: phoneSelectedBg,
      color: phoneSelectedOn,
    },
  },
});

/** Leads to Activity instead of filtering, so it stands apart at the end. */
export const chipLink = style({ marginLeft: 'auto' });

export const chipCount = style({
  minWidth: toRem(18),
  padding: `${toRem(1)} ${toRem(6)}`,
  borderRadius: toRem(9),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  fontSize: toRem(11.5),
  lineHeight: toRem(16),
  fontWeight: 700,
  textAlign: 'center',
  fontVariantNumeric: 'tabular-nums',
});

/** Coral only for attention: the unread rooms include a mention. */
export const chipCountMention = style({
  backgroundColor: rimpoAccent.Main,
  color: rimpoAccent.OnMain,
});

/* List */

export const list = style([phoneTabRootList, { paddingTop: toRem(2) }]);

/** The virtualized rows' sizer; each row sits in an absolutely positioned tile. */
export const virtualList = style({
  position: 'relative',
  width: '100%',
});

export const rowTile = style({});

// Conversation rows have no dividers; the 72 dp rhythm separates them.
globalStyle(`${rowTile} ${listRow}`, { gap: toRem(14) });
globalStyle(`${rowTile} ${listRowContent}`, { borderBottomColor: 'transparent' });
globalStyle(`${rowTile} ${listRowSubtitle}`, { opacity: 1 });

export const sectionLabel = style({
  padding: `${toRem(12)} ${toRem(20)} ${toRem(6)}`,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: phoneMuted,
});

/** Under the row it is about, on the edge of its text. */
export const rowError = style({
  margin: 0,
  padding: `0 ${toRem(16)} ${toRem(8)} ${toRem(78)}`,
  color: color.Critical.Main,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

/* Conversation row: name and time, then preview and count */

export const rowAvatar = style({
  position: 'relative',
  display: 'flex',
});

/** A small mint Bot tag on the avatar of rooms with agents. */
export const agentTag = style({
  position: 'absolute',
  right: toRem(-3),
  bottom: toRem(-3),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(20),
  height: toRem(20),
  borderRadius: toRem(7),
  backgroundColor: color.Background.Container,
  selectors: {
    '&::before': {
      content: '""',
      position: 'absolute',
      inset: toRem(2.5),
      borderRadius: toRem(5),
      backgroundColor: color.Primary.Main,
    },
  },
});

export const agentTagIcon = style({
  position: 'relative',
  width: toRem(10),
  height: toRem(10),
  color: color.Primary.OnMain,
});

/** Read by screen readers only. */
export const srOnly = style({
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
});

export const presenceDot = style({
  position: 'absolute',
  right: toRem(-1),
  bottom: toRem(-1),
  width: toRem(14),
  height: toRem(14),
  borderRadius: '50%',
  backgroundColor: color.Success.Main,
  boxShadow: `0 0 0 ${toRem(3)} ${color.Background.Container}`,
});

export const rowLine = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  minWidth: 0,
});

export const rowName = style({
  ...ellipsis,
  flexGrow: 1,
  minWidth: 0,
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: 600,
  letterSpacing: '-0.005em',
});

export const rowTime = style({
  flexShrink: 0,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 400,
  color: phoneMuted,
  fontVariantNumeric: 'tabular-nums',
});

export const rowTimeUnread = style({
  color: color.Primary.Main,
  fontWeight: 600,
});

export const rowPreview = style({
  ...ellipsis,
  flexGrow: 1,
  minWidth: 0,
  marginTop: toRem(3),
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const rowSender = style({
  fontWeight: 600,
  color: color.Background.OnContainer,
});

export const rowIndicators = style({
  display: 'flex',
  alignItems: 'center',
  flexShrink: 0,
  gap: toRem(6),
  marginTop: toRem(3),
});

export const badge = style({
  minWidth: toRem(22),
  height: toRem(22),
  padding: `0 ${toRem(7)}`,
  borderRadius: toRem(11),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  fontSize: toRem(12),
  lineHeight: 1,
  fontWeight: 700,
  fontVariantNumeric: 'tabular-nums',
});

/** Unread messages the server does not count (notices): a mint dot, as on desktop. */
export const unreadDot = style({
  width: toRem(10),
  height: toRem(10),
  borderRadius: '50%',
  backgroundColor: color.Primary.Main,
});

/** Coral, for a room whose unread messages mention you. */
export const badgeMention = style({
  backgroundColor: rimpoAccent.Main,
  color: rimpoAccent.OnMain,
});

export const mutedIcon = style({
  display: 'flex',
  opacity: 0.5,
});

/* Sheets */

export const sheetSection = style({
  padding: `${toRem(8)} ${toRem(16)} ${toRem(4)}`,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: phoneMuted,
});

/* Space switcher: rows are told apart by their spacing, and one line parts the two groups. */

export const entryItem = style({
  position: 'relative',
  isolation: 'isolate',
  display: 'flex',
  alignItems: 'center',
});

export const entryItemSelected = style({
  '::before': {
    content: '""',
    position: 'absolute',
    inset: `0 ${toRem(8)}`,
    zIndex: -1,
    borderRadius: toRem(16),
    // Lighter than the tile of a space without a picture, which has the full tint.
    backgroundColor: `color-mix(in srgb, ${phoneSelectedBg} 45%, transparent)`,
  },
});

export const entryItemRow = style({ flexGrow: 1, minWidth: 0 });

export const entryManage = style({ marginRight: toRem(8), color: phoneMuted });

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

// Confirm sheets share the phone form styles.
export { confirm, confirmActions, criticalButton } from '../chrome/forms.css';

export const flatButton = sheetActionButton;

export const error = style({
  color: color.Critical.Main,
});

/* Join a room */

export const form = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(16),
  padding: `${toRem(4)} ${toRem(16)} ${toRem(16)}`,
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
  borderRadius: toRem(14),
  border: `${toRem(1.5)} solid ${phoneFieldLine}`,
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  fontSize: toRem(16),
  outline: 'none',
  selectors: {
    '&:focus': {
      borderColor: color.Primary.Main,
      boxShadow: `inset 0 0 0 ${toRem(0.5)} ${color.Primary.Main}`,
    },
    '&[aria-invalid="true"]': {
      borderColor: color.Critical.Main,
      boxShadow: `inset 0 0 0 ${toRem(1)} ${color.Critical.Main}`,
    },
    '&::placeholder': { color: phoneMuted, opacity: 1 },
  },
});

export const fullButton = style({
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  height: toRem(52),
  borderRadius: toRem(26),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  fontSize: toRem(16),
  fontWeight: 650,
});
