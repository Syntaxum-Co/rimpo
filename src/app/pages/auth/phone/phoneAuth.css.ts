import { globalStyle, style } from '@vanilla-extract/css';
import { toRem } from 'folds';
import { rimpoSidebar } from '../../../../colors.css';
import { CellArea } from '../../../components/auth-background';
import { phoneFieldLine } from '../../client/phone/chrome/chrome.css';
import {
  CardNote,
  FieldLabel,
  FieldMessage,
  InlineLink,
  PrimaryButton,
  SecondaryButton,
  StepSubtitle,
  Suggestion,
  TextButton,
  TextField,
  authColors,
} from '../styles.css';

/** The sheet's fill, also given to the Android navigation bar under it. */
export const sheetColor = authColors.field;

const IME = 'var(--rimpo-inset-ime, 0px)';
const TOP = 'var(--phone-top, 0px)';
const BOTTOM = 'var(--phone-bottom, 0px)';
const TOUCH = toRem(48);
const HERO_SIDE = toRem(28);

/** The grid fades out from the top; its cells only light up where it shows. */
export const gridMask = 'linear-gradient(180deg, #000 0%, transparent 70%)';
export const gridCells: CellArea = { top: 0, left: 0, width: 1, height: 0.5 };

/** The whole screen, always dark: a petrol glow at the top over main's page color. */
export const screen = style({
  position: 'relative',
  isolation: 'isolate',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  backgroundColor: authColors.page,
  backgroundImage: `radial-gradient(120% 70% at 50% 0%, ${rimpoSidebar} 0%, ${authColors.page} 60%)`,
  color: authColors.text,
});

export const grid = style({
  position: 'absolute',
  inset: 0,
  zIndex: 0,
  pointerEvents: 'none',
});

/**
 * Takes the space above the sheet. Its items wrap into a second, clipped column when the
 * keyboard leaves too little room: the description goes first, then the headline.
 */
export const hero = style({
  position: 'relative',
  zIndex: 1,
  flex: '1 1 0',
  minHeight: `calc(${TOP} + ${toRem(16)})`,
  boxSizing: 'border-box',
  padding: `calc(${TOP} + ${toRem(56)}) ${HERO_SIDE} ${toRem(16)}`,
  display: 'flex',
  flexDirection: 'column',
  flexWrap: 'wrap',
  alignContent: 'flex-start',
  // The clip is the padding edge: this gap starts the second column past it.
  columnGap: HERO_SIDE,
  overflow: 'hidden',
});

export const appTile = style({
  display: 'block',
  flexShrink: 0,
  width: toRem(64),
  height: toRem(64),
  borderRadius: toRem(18),
  // An inset shadow would paint under the image, so the mint edge is an outline.
  outline: `${toRem(1)} solid ${authColors.accentRing}`,
  outlineOffset: toRem(-1),
  boxShadow: `0 ${toRem(10)} ${toRem(30)} rgba(0, 0, 0, 0.4)`,
});

export const headline = style({
  flexShrink: 0,
  width: '100%',
  margin: `${toRem(28)} 0 0`,
  fontSize: toRem(30),
  fontWeight: 700,
  lineHeight: 1.15,
  letterSpacing: '-0.025em',
});

/**
 * Two balanced lines, as in the mockup. The cap sits on the text, not the heading, so the
 * hero's first column stays full width and wrapped items stay out of sight.
 */
export const headlineText = style({
  display: 'block',
  maxWidth: toRem(280),
  textWrap: 'balance',
});

export const description = style({
  flexShrink: 0,
  width: '100%',
  margin: `${toRem(10)} 0 0`,
  fontSize: toRem(15),
  lineHeight: 1.45,
  color: authColors.muted,
});

/**
 * The form: a bottom sheet anchored to the keyboard. Its own bottom padding clears the
 * navigation bar, which the keyboard covers while it is open.
 */
export const sheet = style({
  position: 'relative',
  zIndex: 1,
  flex: '0 1 auto',
  minHeight: 0,
  marginBottom: IME,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  boxSizing: 'border-box',
  padding: `${toRem(24)} ${toRem(24)} calc(${toRem(24)} + max(0px, ${BOTTOM} - ${IME}))`,
  backgroundColor: sheetColor,
  borderRadius: `${toRem(28)} ${toRem(28)} 0 0`,
  boxShadow: `0 -1px 0 ${authColors.cardLine}`,
  color: authColors.text,
});

// Main's step components, sized for touch: 56 dp fields and 48 dp or larger targets.

const field = {
  minHeight: toRem(56),
  borderRadius: toRem(14),
  backgroundColor: authColors.page,
  boxShadow: `inset 0 0 0 ${toRem(1.5)} ${phoneFieldLine}`,
};
const fieldFocus = { boxShadow: `inset 0 0 0 ${toRem(2)} ${authColors.accent}` };
const fieldInvalid = { boxShadow: `inset 0 0 0 ${toRem(2)} ${authColors.errorLine}` };

globalStyle(`${sheet} ${TextField}`, {
  ...field,
  height: toRem(56),
  padding: `0 ${toRem(44)} 0 ${toRem(16)}`,
  border: 'none',
  fontSize: toRem(16),
});
globalStyle(`${sheet} ${TextField}:focus`, fieldFocus);
globalStyle(`${sheet} ${TextField}[aria-invalid="true"]`, fieldInvalid);
globalStyle(`${sheet} ${TextField}[data-found="true"]`, fieldFocus);

// Folds text inputs (login and register forms) draw their border on the wrapper. Main's own
// server field and checkboxes are left out, so nothing is styled twice.
const foldsField = `${sheet} div:has(> input:not(${TextField}):not([type="checkbox"]))`;
globalStyle(foldsField, field);
globalStyle(`${foldsField}:has(> input:focus)`, fieldFocus);
globalStyle(`${foldsField}:has(> input[aria-invalid="true"])`, fieldInvalid);
globalStyle(`${sheet} input`, { fontSize: toRem(16) });
globalStyle(`${sheet} input::placeholder`, { color: authColors.faint, opacity: 1 });

// The forms' folds labels; main's server label already has its own class.
const label = { fontSize: toRem(13), fontWeight: 600, color: authColors.muted };
globalStyle(`${sheet} label:not(${FieldLabel})`, label);
globalStyle(`${sheet} ${FieldLabel}`, label);
globalStyle(`${sheet} ${FieldMessage}`, { fontSize: toRem(13) });
globalStyle(`${sheet} ${StepSubtitle}`, { fontSize: toRem(15) });
globalStyle(`${sheet} ${CardNote}`, { fontSize: toRem(13) });

const pill = {
  minHeight: toRem(54),
  borderRadius: toRem(27),
  fontSize: toRem(16),
  fontWeight: 700,
};
globalStyle(`${sheet} ${PrimaryButton}, ${sheet} ${SecondaryButton}`, pill);
globalStyle(`${sheet} button[type="submit"]`, pill);
// Folds buttons set their label's type on an inner span.
globalStyle(`${sheet} button[type="submit"] > span`, { fontSize: toRem(16), fontWeight: 700 });
globalStyle(`${sheet} a${PrimaryButton}`, { color: authColors.onAccent });
globalStyle(`${sheet} a${SecondaryButton}`, { color: authColors.text });

globalStyle(`${sheet} ${TextButton}, ${sheet} ${InlineLink}, ${sheet} ${Suggestion}`, {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: TOUCH,
});
globalStyle(`${sheet} ${TextButton}`, { fontSize: toRem(14) });
globalStyle(`${sheet} ${InlineLink}`, { padding: `0 ${toRem(4)}`, fontSize: toRem(14) });
globalStyle(`${sheet} ${Suggestion}`, { padding: `0 ${toRem(16)}`, fontSize: toRem(14) });
globalStyle(`${sheet} a`, { color: authColors.accent });
globalStyle(`${sheet} a:not([class])`, {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: TOUCH,
});
