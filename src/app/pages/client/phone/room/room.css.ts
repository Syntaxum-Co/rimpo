import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { phoneFieldLine, phoneRaised, sheetActionButton } from '../chrome/chrome.css';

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

export const preview = style({
  margin: `0 ${toRem(24)} ${toRem(8)}`,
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

/* Room info */

export const info = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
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

export const groupTitle = style({
  margin: 0,
  padding: `${toRem(16)} ${toRem(16)} ${toRem(4)}`,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: color.Primary.Main,
});

export const groupNote = style({
  padding: `${toRem(4)} ${toRem(16)} ${toRem(16)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  opacity: 0.72,
});

export const moreButton = style([sheetActionButton, { margin: `0 0 ${toRem(8)} ${toRem(4)}` }]);

export const submit = style({
  selectors: { '&:disabled': { opacity: 0.48 } },
});
