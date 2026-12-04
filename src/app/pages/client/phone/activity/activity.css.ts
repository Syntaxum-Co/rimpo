import { globalStyle, keyframes, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { rimpoAccent } from '../../../../../colors.css';
import {
  listRow,
  listRowContent,
  NAV_DOCK_SPACE,
  phoneMuted,
  phoneRaised,
  phoneTabRootList,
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

/* Chips row, with "Mark all as read" at its end */

export const toolbar = style({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
});

export const toolbarChips = style({
  flexGrow: 1,
  minWidth: 0,
});

/** A 48 dp target around a 36 dp round mint glyph. */
export const markRead = style({
  ...resetButton,
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(48),
  height: toRem(48),
  marginTop: toRem(6),
  marginRight: toRem(8),
  borderRadius: '50%',
  color: color.Primary.Main,
  selectors: {
    ...resetButton.selectors,
    '&[aria-disabled="true"]': { opacity: 0.5 },
  },
});

/* List */

export const list = style([phoneTabRootList, { paddingTop: toRem(4) }]);

/** Mention rows: no dividers, like Chats; the 72 dp rhythm separates them. */
export const rows = style({});
globalStyle(`${rows} ${listRow}`, { gap: toRem(14) });
globalStyle(`${rows} ${listRowContent}`, { borderBottomColor: 'transparent' });

export const sectionLabel = style({
  margin: 0,
  padding: `${toRem(14)} ${toRem(20)} ${toRem(6)}`,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: phoneMuted,
});

/* Mention row */

/** "in #room" after the sender: same line, quieter. */
export const titleContext = style({
  ...ellipsis,
  flexShrink: 1000,
  minWidth: 0,
  fontSize: toRem(14),
  lineHeight: toRem(22),
  fontWeight: 400,
  color: phoneMuted,
});

export const sender = style({
  ...ellipsis,
  flexShrink: 1,
  minWidth: 0,
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: 600,
  letterSpacing: '-0.005em',
});

export const titleText = style({
  display: 'flex',
  alignItems: 'baseline',
  gap: toRem(5),
  flexGrow: 1,
  minWidth: 0,
});

export const timeUnread = style({
  color: rimpoAccent.Main,
  fontWeight: 600,
});

export const excerpt = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(5),
  flexGrow: 1,
  minWidth: 0,
  marginTop: toRem(3),
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const excerptText = style({ ...ellipsis, minWidth: 0 });

export const excerptUnread = style({
  color: color.Background.OnContainer,
});

export const kindIcon = style({
  display: 'flex',
  flexShrink: 0,
  width: toRem(16),
  height: toRem(16),
});

/** Coral, for a mention you have not read: the same attention as the tab's dot. */
export const unreadDot = style({
  flexShrink: 0,
  width: toRem(10),
  height: toRem(10),
  marginTop: toRem(3),
  borderRadius: '50%',
  backgroundColor: rimpoAccent.Main,
});

/* Invite row: the room, who invited you, then Decline and Accept under the text */

export const invite = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: toRem(14),
  padding: `${toRem(12)} ${toRem(16)}`,
});

export const inviteBody = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
});

export const inviteLine = style({
  ...ellipsis,
  marginTop: toRem(3),
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const inviteNote = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  marginTop: toRem(4),
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: phoneMuted,
});

export const inviteNoteIcon = style({
  display: 'flex',
  flexShrink: 0,
  color: color.Warning.Main,
});

export const inviteActions = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: toRem(8),
  marginTop: toRem(10),
});

const inviteButton = style({
  ...resetButton,
  position: 'relative',
  height: toRem(40),
  minWidth: toRem(88),
  padding: `0 ${toRem(16)}`,
  borderRadius: toRem(12),
  fontSize: toRem(14),
  fontWeight: 600,
  selectors: {
    ...resetButton.selectors,
    // A 48 dp touch target around the 40 dp button.
    '&::after': { content: '""', position: 'absolute', inset: `${toRem(-4)} 0` },
    '&[aria-disabled="true"]': { opacity: 0.6 },
  },
});

export const acceptButton = style([
  inviteButton,
  { backgroundColor: color.Primary.Main, color: color.Primary.OnMain },
]);

export const declineButton = style([
  inviteButton,
  { backgroundColor: phoneRaised, color: color.Background.OnContainer },
]);

export const error = style({
  marginTop: toRem(8),
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: color.Critical.Main,
});

/* Empty and failed states */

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
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: 600,
});

export const emptyText = style({
  maxWidth: toRem(280),
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

/** "Couldn't load your mentions": an inline note on the raised surface, with a retry. */
export const notice = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  margin: `${toRem(8)} ${toRem(16)}`,
  padding: `${toRem(8)} ${toRem(8)} ${toRem(8)} ${toRem(14)}`,
  borderRadius: toRem(12),
  backgroundColor: phoneRaised,
  fontSize: toRem(13.5),
  lineHeight: toRem(19),
});

export const noticeText = style({ flexGrow: 1, minWidth: 0 });

export const noticeAction = style({
  ...resetButton,
  flexShrink: 0,
  height: toRem(40),
  padding: `0 ${toRem(12)}`,
  borderRadius: toRem(10),
  color: color.Primary.Main,
  fontWeight: 600,
});

/* "You joined launch · Open": a petrol snackbar above the floating nav */

export const snackbar = style({
  position: 'absolute',
  left: toRem(16),
  right: toRem(16),
  bottom: NAV_DOCK_SPACE,
  zIndex: 1,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  minHeight: toRem(48),
  padding: `${toRem(4)} ${toRem(4)} ${toRem(4)} ${toRem(16)}`,
  borderRadius: toRem(12),
  backgroundColor: color.Background.Container,
  color: color.Background.OnContainer,
  boxShadow: `0 ${toRem(6)} ${toRem(20)} rgba(0, 0, 0, 0.24)`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const snackbarText = style({ ...ellipsis, flexGrow: 1, minWidth: 0 });

export const snackbarAction = style({
  ...resetButton,
  flexShrink: 0,
  height: toRem(40),
  padding: `0 ${toRem(12)}`,
  borderRadius: toRem(10),
  color: color.Primary.Main,
  fontWeight: 650,
});

/* "Possible spam (N)": one collapsed row in the invites, opened on demand */

export const spamRow = style({
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(14),
  width: '100%',
  minHeight: toRem(56),
  padding: `0 ${toRem(20)} 0 ${toRem(16)}`,
  textAlign: 'left',
  color: phoneMuted,
});

export const spamIcon = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(48),
  height: toRem(32),
  color: color.Warning.Main,
});

export const spamLabel = style({
  ...ellipsis,
  flexGrow: 1,
  minWidth: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: 600,
});

/* "New mentions": a mint pill pinned over the top of a list that was scrolled down */

export const newPillDock = style({
  position: 'sticky',
  top: toRem(4),
  zIndex: 1,
  height: 0,
  display: 'flex',
  justifyContent: 'center',
  overflow: 'visible',
});

export const newPill = style({
  ...resetButton,
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  height: toRem(36),
  padding: `0 ${toRem(14)} 0 ${toRem(10)}`,
  borderRadius: toRem(18),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  boxShadow: `0 ${toRem(4)} ${toRem(14)} rgba(0, 0, 0, 0.22)`,
  fontSize: toRem(13.5),
  fontWeight: 650,
  selectors: {
    ...resetButton.selectors,
    // A 48 dp touch target around the 36 dp pill.
    '&::after': { content: '""', position: 'absolute', inset: `${toRem(-6)} 0` },
  },
});

/* First load: rows in the v2 shape, softly pulsing */

const pulse = keyframes({
  '0%': { opacity: 1 },
  '50%': { opacity: 0.55 },
  '100%': { opacity: 1 },
});

export const skeletonRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(14),
  height: toRem(72),
  padding: `0 ${toRem(16)}`,
  animation: `${pulse} 1.4s ease-in-out infinite`,
  '@media': { '(prefers-reduced-motion: reduce)': { animation: 'none' } },
});

export const skeletonAvatar = style({
  flexShrink: 0,
  width: toRem(48),
  height: toRem(48),
  borderRadius: toRem(14),
  backgroundColor: phoneRaised,
});

export const skeletonText = style({
  flexGrow: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(8),
});

export const skeletonLine = style({
  width: '62%',
  height: toRem(12),
  borderRadius: toRem(6),
  backgroundColor: phoneRaised,
});

export const skeletonLineShort = style([skeletonLine, { width: '84%' }]);
