import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { duration, easing, MOTION_OK } from '../../styles/Motion.css';
import { phoneFieldLine, phoneMuted, phoneRaised } from '../../styles/phoneTokens.css';

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(-2),
} as const;

const button = {
  boxSizing: 'border-box',
  margin: 0,
  border: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  textAlign: 'left',
} as const;

/* The card */

/** In a conversation a poll is a message: no wider than the other cards. */
export const card = style({
  boxSizing: 'border-box',
  width: toRem(480),
  maxWidth: '100%',
  marginTop: toRem(4),
  padding: `${toRem(14)} ${toRem(16)} ${toRem(8)}`,
  borderRadius: toRem(12),
  border: `1px solid ${color.Surface.ContainerLine}`,
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  overflowWrap: 'anywhere',
});

export const kind = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: toRem(6),
  margin: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: phoneMuted,
});

export const question = style({
  margin: `${toRem(4)} 0 ${toRem(6)}`,
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: 600,
  whiteSpace: 'pre-wrap',
});

export const options = style({ margin: 0, padding: 0, listStyle: 'none' });

/** The whole row votes. Its hover reaches past the text, which stays on the card's edge. */
export const option = style({
  ...button,
  display: 'flex',
  alignItems: 'flex-start',
  gap: toRem(12),
  width: `calc(100% + ${toRem(16)})`,
  maxWidth: 'none',
  minHeight: toRem(40),
  margin: `0 ${toRem(-8)}`,
  padding: toRem(8),
  borderRadius: toRem(8),
  fontSize: toRem(15),
  lineHeight: toRem(22),
  selectors: {
    'button&': { cursor: 'pointer' },
    '&:focus-visible': focusRing,
  },
  '@media': {
    '(hover: hover)': { selectors: { 'button&:hover': { backgroundColor: phoneRaised } } },
  },
});

export const optionPhone = style({
  minHeight: toRem(48),
  paddingTop: toRem(12),
  paddingBottom: toRem(12),
});

/** Round for one choice, square for several; a check inside once chosen. */
export const mark = style({
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  width: toRem(20),
  height: toRem(20),
  marginTop: toRem(1),
  borderRadius: '50%',
  border: `${toRem(2)} solid ${phoneFieldLine}`,
  color: 'transparent',
});

export const markSquare = style({ borderRadius: toRem(5) });

export const markOn = style({
  borderColor: color.Primary.Main,
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
});

/** A closed poll has nothing to choose: only my own choice keeps its mark. */
export const markClosed = style({ borderColor: 'transparent' });

export const optionBody = style({ flexGrow: 1, minWidth: 0 });

export const optionLine = style({ display: 'flex', alignItems: 'baseline', gap: toRem(12) });

export const optionText = style({ flexGrow: 1, minWidth: 0 });

export const strong = style({ fontWeight: 600 });

export const count = style({
  flexShrink: 0,
  fontSize: toRem(13),
  color: phoneMuted,
  fontVariantNumeric: 'tabular-nums',
});

export const bar = style({
  display: 'block',
  height: toRem(6),
  marginTop: toRem(6),
  borderRadius: toRem(3),
  backgroundColor: phoneRaised,
  overflow: 'hidden',
});

export const barFill = style({
  display: 'block',
  height: '100%',
  borderRadius: toRem(3),
  backgroundColor: color.Primary.Main,
  '@media': {
    [MOTION_OK]: { transition: `width ${duration.Slow} ${easing.Standard}` },
  },
});

/** Once the poll ended, only the winner keeps the accent. */
export const barLost = style({ backgroundColor: phoneFieldLine });

export const winner = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  marginTop: toRem(4),
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: 600,
  color: color.Primary.Main,
});

export const note = style({
  margin: 0,
  padding: `${toRem(4)} 0`,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: phoneMuted,
});

export const problem = style([note, { color: color.Critical.Main }]);

export const footer = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  columnGap: toRem(16),
  minHeight: toRem(32),
});

export const textButton = style({
  ...button,
  minHeight: toRem(32),
  padding: 0,
  borderRadius: toRem(6),
  color: color.Primary.Main,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: 600,
  cursor: 'pointer',
  selectors: { '&:focus-visible': focusRing },
  '@media': {
    '(hover: hover)': { selectors: { '&:hover': { textDecoration: 'underline' } } },
  },
});

export const textButtonPhone = style({ minHeight: toRem(48), minWidth: toRem(48) });

/** The line that says a poll ended, which opens it. */
export const endLine = style({
  ...button,
  padding: 0,
  borderRadius: toRem(4),
  cursor: 'pointer',
  overflowWrap: 'anywhere',
  selectors: { '&:focus-visible': { ...focusRing, outlineOffset: toRem(2) } },
  '@media': {
    '(hover: hover)': { selectors: { '&:hover': { textDecoration: 'underline' } } },
  },
});

/* Who voted */

export const voters = style({ padding: `${toRem(4)} 0 ${toRem(12)}` });

export const votersOption = style({
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: toRem(16),
  margin: 0,
  padding: `${toRem(12)} ${toRem(16)} ${toRem(4)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: 600,
  overflowWrap: 'anywhere',
});

export const votersList = style({ margin: 0, padding: 0, listStyle: 'none' });

/* Creating one */

export const dialog = style({
  display: 'flex',
  flexDirection: 'column',
  width: `min(${toRem(480)}, calc(100vw - 2rem))`,
  maxHeight: 'calc(100vh - 4rem)',
});

export const dialogBody = style({ minHeight: 0, overflowY: 'auto' });

export const form = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(20),
  padding: toRem(16),
});

export const field = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(6),
  minWidth: 0,
  margin: 0,
  padding: 0,
  border: 'none',
});

export const label = style({
  padding: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: 600,
});

export const optionFields = style({ display: 'flex', flexDirection: 'column', gap: toRem(8) });

export const error = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: color.Critical.Main,
});

/** The field a problem is about; the text under it says which. */
export const fieldWrong = style({
  selectors: { '&&': { boxShadow: `inset 0 0 0 ${toRem(2)} ${color.Critical.Main}` } },
});

export const setting = style({ display: 'flex', alignItems: 'center', gap: toRem(16) });

export const settingText = style({ flexGrow: 1, minWidth: 0 });

export const actions = style({
  display: 'flex',
  flexShrink: 0,
  justifyContent: 'flex-end',
  gap: toRem(8),
  padding: toRem(16),
});

/** Phone: a page over the conversation, as a form is longer than a sheet. */
export const page = style({
  position: 'fixed',
  inset: 0,
  zIndex: 400,
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  outline: 'none',
});

export const pageOptions = style({ padding: `${toRem(6)} ${toRem(16)} ${toRem(10)}` });
