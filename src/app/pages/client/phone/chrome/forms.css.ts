import { globalStyle, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { duration, easing } from '../../../../styles/Motion.css';
import {
  BOTTOM_OVER_KEYBOARD,
  KEYBOARD_SPACE,
  listRowContent,
  phoneFieldLine,
  phoneMuted,
  phoneRaised,
  sheetActionButton,
} from './chrome.css';

/*
 * Native phone forms, shared by the Agent Manager and Settings: grouped sections, 56 dp
 * fields, value rows that open pickers, switch rows, radio sheets and confirm sheets.
 */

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

/* Screens */

/** A pushed form screen: the app bar, then the scrolling body. */
export const screen = style({
  position: 'relative',
  flexGrow: 1,
  minWidth: 0,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  boxSizing: 'border-box',
  paddingBottom: KEYBOARD_SPACE,
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
});

export const body = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'none',
  paddingBottom: `calc(${toRem(24)} + ${BOTTOM_OVER_KEYBOARD})`,
});

export const state = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: toRem(12),
  padding: `${toRem(20)} ${toRem(20)}`,
  fontSize: toRem(14.5),
  lineHeight: toRem(21),
  color: phoneMuted,
});

/** "Save" in the app bar: a 48 dp text action, mint, dimmed while there is nothing to save. */
export const saveAction = style({
  ...resetButton,
  minWidth: toRem(64),
  height: toRem(48),
  padding: `0 ${toRem(16)}`,
  borderRadius: toRem(24),
  color: color.Primary.Main,
  fontSize: toRem(15),
  fontWeight: 650,
  selectors: {
    ...resetButton.selectors,
    '&:disabled': { opacity: 0.38 },
  },
});

/** A plain-language failure under the app bar. */
export const alert = style({
  margin: `${toRem(12)} ${toRem(16)} 0`,
  padding: `${toRem(12)} ${toRem(14)}`,
  borderRadius: toRem(12),
  backgroundColor: `color-mix(in srgb, ${color.Critical.Main} 12%, transparent)`,
  color: color.Critical.Main,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

/** A failure under the app bar as colored text and an icon, without a tinted block. */
export const inlineAlert = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: toRem(10),
  margin: 0,
  padding: `${toRem(12)} ${toRem(16)} 0`,
  color: color.Critical.Main,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

/** A sheet holding one field and its Cancel / Done actions. */
export const sheetForm = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(4),
  paddingBottom: toRem(16),
});

/* Sections */

export const section = style({
  paddingBottom: toRem(8),
  selectors: { '& + &': { borderTop: `${toRem(8)} solid ${color.Background.Container}` } },
});

// The section already groups its rows, so they carry no line between them.
globalStyle(`${section} ${listRowContent}`, { borderBottomColor: 'transparent' });

export const sectionTitle = style({
  margin: 0,
  padding: `${toRem(16)} ${toRem(16)} ${toRem(8)}`,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: color.Primary.Main,
});

export const sectionNote = style({
  padding: `${toRem(4)} ${toRem(16)} ${toRem(12)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

/* Fields: label above, 56 dp box with the field line, helper or error below */

export const field = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(6),
  padding: `${toRem(6)} ${toRem(16)} ${toRem(10)}`,
});

export const label = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: 600,
});

const box = {
  width: '100%',
  minHeight: toRem(56),
  padding: `${toRem(15)} ${toRem(16)}`,
  borderRadius: toRem(14),
  border: `${toRem(1.5)} solid ${phoneFieldLine}`,
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  fontSize: toRem(16),
  lineHeight: toRem(23),
  outline: 'none',
} as const;

const boxStates = {
  '&:focus': {
    borderColor: color.Primary.Main,
    boxShadow: `inset 0 0 0 ${toRem(0.5)} ${color.Primary.Main}`,
  },
  '&[aria-invalid="true"]': {
    borderColor: color.Critical.Main,
    boxShadow: `inset 0 0 0 ${toRem(1)} ${color.Critical.Main}`,
  },
  '&[readonly]': { borderStyle: 'dashed', color: phoneMuted },
  '&::placeholder': { color: phoneMuted, opacity: 1 },
};

export const input = style({ ...box, selectors: boxStates });

/** Grows with its text; no resize handle. */
export const multiline = style({
  ...box,
  display: 'block',
  resize: 'none',
  overflow: 'hidden',
  selectors: boxStates,
});

export const helper = style({
  fontSize: toRem(12.5),
  lineHeight: toRem(17),
  color: phoneMuted,
});

export const error = style({
  fontSize: toRem(12.5),
  lineHeight: toRem(17),
  color: color.Critical.Main,
});

/* Value rows (a setting that opens a picker) and switch rows */

export const valueTitle = style({
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: 500,
});

export const valueText = style({
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const valueError = style([valueText, { color: color.Critical.Main }]);

/** The trailing chevron of rows that open a sheet or a screen; one color everywhere. */
export const chevron = style({
  display: 'flex',
  flexShrink: 0,
  color: phoneMuted,
});

export const switchRow = style({
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(16),
  width: '100%',
  minHeight: toRem(64),
  padding: `${toRem(8)} ${toRem(16)}`,
  textAlign: 'left',
  selectors: {
    ...resetButton.selectors,
    '&[aria-disabled="true"]': { opacity: 0.5 },
  },
});

export const switchText = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
});

export const switchTrack = style({
  position: 'relative',
  flexShrink: 0,
  width: toRem(52),
  height: toRem(32),
  borderRadius: toRem(16),
  border: `${toRem(2)} solid ${phoneFieldLine}`,
  transition: `background-color ${duration.Fast} ${easing.Standard}, border-color ${duration.Fast} ${easing.Standard}`,
  selectors: {
    '&::after': {
      content: '""',
      position: 'absolute',
      top: '50%',
      left: toRem(6),
      width: toRem(16),
      height: toRem(16),
      borderRadius: '50%',
      backgroundColor: phoneFieldLine,
      transform: 'translateY(-50%)',
      transition: `left ${duration.Base} ${easing.Standard}, width ${duration.Fast} ${easing.Standard}, height ${duration.Fast} ${easing.Standard}, background-color ${duration.Fast} ${easing.Standard}`,
    },
    [`${switchRow}[aria-checked="true"] &`]: {
      borderColor: color.Primary.Main,
      backgroundColor: color.Primary.Main,
    },
    [`${switchRow}[aria-checked="true"] &::after`]: {
      left: toRem(22),
      width: toRem(24),
      height: toRem(24),
      backgroundColor: color.Primary.OnMain,
    },
  },
  '@media': { '(prefers-reduced-motion: reduce)': { transition: 'none' } },
});

/* Temperature slider */

export const sliderHead = style({
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: toRem(12),
});

export const sliderValue = style({
  fontSize: toRem(15),
  fontWeight: 650,
  fontVariantNumeric: 'tabular-nums',
  color: color.Primary.Main,
});

const thumb = {
  width: toRem(22),
  height: toRem(22),
  borderRadius: '50%',
  border: 'none',
  backgroundColor: color.Primary.Main,
  boxShadow: `0 0 0 ${toRem(4)} color-mix(in srgb, ${color.Primary.Main} 18%, transparent)`,
};

export const slider = style({
  appearance: 'none',
  width: '100%',
  height: toRem(48),
  margin: 0,
  background: 'transparent',
  outline: 'none',
  selectors: {
    '&::-webkit-slider-runnable-track': {
      height: toRem(4),
      borderRadius: toRem(2),
      background: `linear-gradient(to right, ${color.Primary.Main} var(--fill), ${phoneRaised} var(--fill))`,
    },
    '&::-webkit-slider-thumb': {
      appearance: 'none',
      marginTop: toRem(-9),
      ...thumb,
    },
    '&::-moz-range-track': { height: toRem(4), borderRadius: toRem(2), background: phoneRaised },
    '&::-moz-range-progress': {
      height: toRem(4),
      borderRadius: toRem(2),
      background: color.Primary.Main,
    },
    '&::-moz-range-thumb': thumb,
    '&:focus-visible::-webkit-slider-thumb': focusRing,
  },
});

/* Plain colors */

export const critical = style({
  color: color.Critical.Main,
});

export const warning = style({
  color: color.Warning.Main,
});

export const choiceCheck = style({
  color: color.Primary.Main,
});

/* Radio sheets: one choice per 56 dp row, the radio on the right */

export const radioRow = style({
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(16),
  width: '100%',
  minHeight: toRem(56),
  padding: `${toRem(8)} ${toRem(16)}`,
  textAlign: 'left',
});

export const radioText = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
});

export const radioMark = style({
  position: 'relative',
  flexShrink: 0,
  width: toRem(20),
  height: toRem(20),
  borderRadius: '50%',
  border: `${toRem(2)} solid ${phoneFieldLine}`,
  selectors: {
    [`${radioRow}[aria-checked="true"] &`]: { borderColor: color.Primary.Main },
    [`${radioRow}[aria-checked="true"] &::after`]: {
      content: '""',
      position: 'absolute',
      inset: toRem(3),
      borderRadius: '50%',
      backgroundColor: color.Primary.Main,
    },
  },
});

/* Confirm sheets: a sentence, then the actions on the right */

export const confirm = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(16),
  padding: `0 ${toRem(16)} ${toRem(16)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const confirmActions = style({
  display: 'flex',
  justifyContent: 'flex-end',
  gap: toRem(8),
});

export const criticalButton = style([
  sheetActionButton,
  { backgroundColor: color.Critical.Main, color: color.Critical.OnMain },
]);

/** A warning line: the warning color on the icon and the text, never a filled block. */
export const warningNote = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: toRem(10),
  color: color.Warning.Main,
});

export const warningNoteIcon = style({
  display: 'flex',
  flexShrink: 0,
  paddingTop: toRem(2),
});

/** An edit sheet's sentence above its field. */
export const sheetText = style({
  margin: 0,
  padding: `0 ${toRem(16)} ${toRem(4)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

/** An edit sheet's Cancel and Done. */
export const sheetActions = style([confirmActions, { padding: `0 ${toRem(16)}` }]);
