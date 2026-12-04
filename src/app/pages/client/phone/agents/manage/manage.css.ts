import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { phoneFieldLine, phoneMuted, phoneRaised } from '../../chrome/chrome.css';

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

export const body = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  paddingBottom: `calc(${toRem(24)} + var(--phone-bottom))`,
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

/** A sheet holding one field and its Cancel / Done actions. */
export const sheetForm = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(4),
  padding: `0 ${toRem(8)} ${toRem(16)}`,
});

/* Sections */

export const section = style({
  paddingBottom: toRem(8),
  selectors: { '& + &': { borderTop: `${toRem(8)} solid ${color.Background.Container}` } },
});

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
  '&::placeholder': { color: 'inherit', opacity: 0.48 },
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
});

export const valueText = style({
  display: 'block',
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const valueError = style([valueText, { color: color.Critical.Main }]);

export const switchRow = style({
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(16),
  width: '100%',
  minHeight: toRem(64),
  padding: `${toRem(8)} ${toRem(16)}`,
  textAlign: 'left',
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
  transition: 'background-color 150ms, border-color 150ms',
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
      transition: 'left 150ms, width 150ms, height 150ms, background-color 150ms',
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

/* List rows */

export const nameLine = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  minWidth: 0,
});

export const offTag = style({
  flexShrink: 0,
  height: toRem(18),
  padding: `0 ${toRem(6)}`,
  borderRadius: toRem(6),
  backgroundColor: phoneRaised,
  color: phoneMuted,
  fontSize: toRem(11),
  lineHeight: toRem(18),
  fontWeight: 700,
});

export const critical = style({
  color: color.Critical.Main,
});

export const choiceCheck = style({
  color: color.Primary.Main,
});
