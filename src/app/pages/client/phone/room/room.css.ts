import { globalStyle, style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, toRem } from 'folds';
import {
  listRowContent,
  phoneFieldLine,
  phoneMuted,
  phoneRaised,
  phoneSelectedBg,
  phoneSelectedOn,
  sheetActionButton,
} from '../chrome/chrome.css';
import { Pressable } from '../../../../styles/Motion.css';
import { Base as emojiBoardBase } from '../../../../components/emoji-board/components/styles.css';

const resetButton = {
  border: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  cursor: 'default',
} as const;

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(-2),
} as const;

/* Room screen */

export const screen = style({
  position: 'relative',
  flexGrow: 1,
  minHeight: 0,
  // Never wider than the phone: a wide table or a long unbroken reply line in a message
  // must wrap or truncate inside the screen, not push the whole screen sideways.
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: color.Surface.Container,
});

export const hash = style({
  opacity: 0.72,
  marginRight: toRem(4),
});

/* Message actions sheet */

export const quickReactions = style({
  display: 'flex',
  justifyContent: 'space-between',
  gap: toRem(4),
  padding: `0 ${toRem(16)} ${toRem(8)}`,
});

export const quickReaction = style({
  ...resetButton,
  width: toRem(48),
  height: toRem(48),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: '50%',
  backgroundColor: phoneRaised,
  fontSize: toRem(22),
  lineHeight: 1,
  selectors: { '&:focus-visible': focusRing },
});

/** The message on top of its actions: tapping it leads to choosing a part of its text. */
export const previewRow = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(16),
    width: '100%',
    minHeight: toRem(56),
    padding: `${toRem(8)} ${toRem(16)}`,
    color: 'inherit',
    textAlign: 'start',
    cursor: 'default',
  },
]);

export const previewSelect = style({
  flexShrink: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: 600,
  color: color.Primary.Main,
});

export const selectText = style({
  margin: 0,
  padding: `0 ${toRem(16)} ${toRem(16)}`,
  fontSize: toRem(16),
  lineHeight: toRem(24),
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
  WebkitUserSelect: 'text',
  userSelect: 'text',
});

/** Stays in view while a long text scrolls. */
export const selectFooter = style({
  position: 'sticky',
  // The sheet's own space under its content.
  bottom: toRem(-8),
  padding: `${toRem(8)} ${toRem(16)}`,
  backgroundColor: color.Surface.Container,
});

export const preview = style({
  flexGrow: 1,
  minWidth: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  opacity: 0.72,
  overflow: 'hidden',
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
});

/* Ask an agent */

export const textArea = style({
  minHeight: toRem(112),
  padding: toRem(14),
  borderRadius: toRem(14),
  border: `${toRem(1.5)} solid ${phoneFieldLine}`,
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  fontSize: toRem(16),
  lineHeight: toRem(24),
  resize: 'none',
  outline: 'none',
  selectors: {
    '&:focus': {
      borderColor: color.Primary.Main,
      boxShadow: `inset 0 0 0 ${toRem(1)} ${color.Primary.Main}`,
    },
  },
});

export const note = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  opacity: 0.72,
});

export const sheetNote = style({
  margin: 0,
  padding: `${toRem(4)} ${toRem(16)} ${toRem(12)}`,
  fontSize: toRem(15),
  lineHeight: toRem(20),
  color: phoneMuted,
});

/* Room info */

export const info = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'none',
  paddingBottom: 'var(--phone-bottom)',
});

export const infoHeader = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(8),
  padding: `${toRem(24)} ${toRem(24)} ${toRem(16)}`,
  textAlign: 'center',
});

export const infoName = style({
  margin: 0,
  fontSize: toRem(20),
  lineHeight: toRem(28),
  fontWeight: 650,
  letterSpacing: '-0.01em',
  wordBreak: 'break-word',
});

export const infoTopic = style({
  fontSize: toRem(14),
  lineHeight: toRem(20),
  opacity: 0.72,
  wordBreak: 'break-word',
});

export const group = style({
  borderTop: `${toRem(8)} solid ${color.Background.Container}`,
});

globalStyle(`${group} ${listRowContent}`, { borderBottomColor: 'transparent' });

export const groupTitle = style({
  margin: 0,
  padding: `${toRem(16)} ${toRem(16)} ${toRem(4)}`,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: color.Primary.Main,
});

export const moreButton = style([sheetActionButton, { margin: `0 0 ${toRem(8)} ${toRem(4)}` }]);

export const submit = style({
  selectors: { '&:disabled': { opacity: 0.48 } },
});

/* Emoji sheet */

/** Holds Cinny's emoji board at the sheet's full width. */
/** Emoji and Stickers: 48 dp tabs, the selected one in mint with a mint line under it. */
export const emojiTabs = style({
  display: 'flex',
  gap: toRem(4),
  padding: `0 ${toRem(12)}`,
  borderBottom: `${toRem(1)} solid ${phoneFieldLine}`,
});

export const emojiTab = style({
  ...resetButton,
  position: 'relative',
  minWidth: toRem(88),
  minHeight: toRem(48),
  padding: `0 ${toRem(16)}`,
  fontSize: toRem(14.5),
  fontWeight: 600,
  color: phoneMuted,
  selectors: {
    '&:focus-visible': focusRing,
    '&[aria-selected="true"]': { color: color.Primary.Main },
    '&[aria-selected="true"]::after': {
      content: '""',
      position: 'absolute',
      left: toRem(12),
      right: toRem(12),
      bottom: 0,
      height: toRem(3),
      borderRadius: `${toRem(3)} ${toRem(3)} 0 0`,
      backgroundColor: color.Primary.Main,
    },
  },
});

export const emojiSheet = style({
  display: 'flex',
  height: `min(${toRem(420)}, 60vh)`,
});

// The board drops its popout frame: the sheet is its surface.
globalStyle(`${emojiSheet} ${emojiBoardBase}`, {
  width: '100%',
  maxWidth: 'none',
  height: '100%',
  border: 'none',
  borderRadius: 0,
  boxShadow: 'none',
  backgroundColor: 'transparent',
});

/** The reaction viewer drops its modal frame and takes the sheet's width. */
export const reactionSheet = style({
  display: 'flex',
  height: `min(${toRem(420)}, 60vh)`,
});

globalStyle(`${reactionSheet} > *`, {
  width: '100%',
  maxWidth: 'none',
  backgroundColor: 'transparent',
});

/* Thread screen */

export const threadTimeline = style({
  display: 'flex',
  flexDirection: 'column',
  flexGrow: 1,
  minHeight: 0,
  minWidth: 0,
});

/** Loading, or a thread that could not be loaded: centered in the screen. */
export const threadState = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: toRem(8),
  flexGrow: 1,
  padding: toRem(24),
  textAlign: 'center',
});

export const threadStateTitle = style({
  margin: 0,
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: 600,
});

export const threadReadOnly = style({
  margin: 0,
  padding: `${toRem(14)} ${toRem(16)}`,
  textAlign: 'center',
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

/* Room intro (the start of a room) */

export const intro = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(6),
  padding: `${toRem(32)} ${toRem(24)} ${toRem(20)}`,
  textAlign: 'center',
});

export const introName = style({
  margin: `${toRem(10)} 0 0`,
  fontSize: toRem(20),
  lineHeight: toRem(26),
  fontWeight: 650,
  letterSpacing: '-0.01em',
  overflowWrap: 'anywhere',
});

export const introText = style({
  margin: 0,
  textWrap: 'pretty',
  fontSize: toRem(15),
  lineHeight: toRem(21),
  overflowWrap: 'anywhere',
});

export const introMeta = style({
  margin: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: phoneMuted,
});

/** "Invite people": a tonal mint pill, 48 dp. */
export const introButton = style({
  ...resetButton,
  display: 'inline-flex',
  alignItems: 'center',
  gap: toRem(8),
  minHeight: toRem(48),
  marginTop: toRem(10),
  padding: `0 ${toRem(20)}`,
  borderRadius: toRem(24),
  backgroundColor: phoneSelectedBg,
  color: phoneSelectedOn,
  fontSize: toRem(14.5),
  fontWeight: 600,
  selectors: { '&:focus-visible': focusRing },
});

export const introLink = style([sheetActionButton, { marginTop: toRem(2) }]);

/* Saved messages */

export const savedList = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  paddingBottom: 'var(--phone-bottom, 0px)',
});

export const savedRoom = style({
  fontSize: toRem(13),
  fontWeight: 400,
  color: phoneMuted,
});

/* Room info */

export const infoOrigin = style({ fontSize: toRem(13), lineHeight: toRem(18), color: phoneMuted });

export const quickActions = style({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: toRem(8),
  padding: `0 ${toRem(16)} ${toRem(16)}`,
});

export const quickAction = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(12),
    minHeight: toRem(48),
    padding: `0 ${toRem(14)}`,
    borderRadius: toRem(12),
    border: `${toRem(1)} solid ${color.Surface.ContainerLine}`,
    color: 'inherit',
    fontSize: toRem(15),
    lineHeight: toRem(20),
    fontWeight: 500,
    textAlign: 'left',
    selectors: {
      '&:active': { backgroundColor: color.Surface.ContainerActive },
      '&[aria-pressed=true]': {
        backgroundColor: color.Primary.Container,
        borderColor: color.Primary.ContainerLine,
        color: color.Primary.OnContainer,
      },
    },
  },
]);

export const access = style({ padding: `${toRem(4)} ${toRem(16)} ${toRem(16)}` });

export const accessSummary = style({
  display: 'flex',
  gap: toRem(12),
  margin: 0,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  fontWeight: 500,
});

export const accessFacts = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(10),
  margin: `${toRem(12)} 0 0`,
});

export const accessLabel = style({ fontSize: toRem(12), lineHeight: toRem(16), color: phoneMuted });

export const accessText = style({
  margin: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
});

/** Reads as the facts above it, on the same edge; only the end of the row says it can be copied. */
export const copyFact = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(16),
    width: '100%',
    minHeight: toRem(56),
    // The space under the facts belongs to this row too.
    margin: `${toRem(-14)} 0 ${toRem(4)}`,
    padding: `${toRem(8)} ${toRem(16)}`,
    color: 'inherit',
    textAlign: 'left',
  },
]);

export const copyFactText = style({
  display: 'flex',
  flexDirection: 'column',
  flexGrow: 1,
  minWidth: 0,
});

export const copyFactIcon = style({ flexShrink: 0, color: phoneMuted });

/** In line with the field above it. */
export const inviteFacts = style({ padding: `${toRem(4)} ${toRem(16)}` });

/** Between the files to add and what else can be done with a message. */
export const attachSeparator = style({
  height: toRem(1),
  margin: `${toRem(4)} 0`,
  backgroundColor: color.Surface.ContainerLine,
});
