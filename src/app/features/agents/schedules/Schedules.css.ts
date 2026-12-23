import { style } from '@vanilla-extract/css';
import { color, DefaultReset, FocusOutline, toRem } from 'folds';
import { Select } from '../../settings/styles.css';
import { phoneFieldLine } from '../../../styles/phoneTokens.css';

/** In a phone sheet, whose fields have this margin. */
export const inset = style({ padding: `${toRem(6)} ${toRem(16)} ${toRem(10)}` });

export const fieldLabel = style({
  display: 'block',
  marginBottom: toRem(6),
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: 600,
});

export const days = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, 1fr)',
  gap: toRem(4),
});

export const day = style([
  DefaultReset,
  FocusOutline,
  {
    minWidth: 0,
    height: toRem(40),
    borderRadius: toRem(20),
    border: `${toRem(1.5)} solid ${phoneFieldLine}`,
    color: 'inherit',
    fontSize: toRem(13),
    lineHeight: toRem(18),
    textAlign: 'center',
    cursor: 'pointer',
    '@media': { '(pointer: coarse)': { height: toRem(48), borderRadius: toRem(24) } },
    selectors: {
      '&:hover': { backgroundColor: color.Surface.ContainerHover },
      '&[aria-pressed=true]': {
        borderColor: color.Primary.Main,
        backgroundColor: color.Primary.Main,
        color: color.Primary.OnMain,
        fontWeight: 600,
      },
    },
  },
]);

export const search = style({ flexGrow: 0, margin: `0 ${toRem(16)} ${toRem(8)}` });

export const zone = style({ position: 'relative' });

/** A list of some four hundred: the system's own, looking like the other selects. */
export const zoneSelect = style([
  Select,
  { width: '100%', maxWidth: '100%', fontSize: toRem(14), appearance: 'none' },
]);

export const zoneMark = style({
  position: 'absolute',
  top: `calc(50% - ${toRem(8)})`,
  right: toRem(12),
  pointerEvents: 'none',
});

/** On desktop, inside the dialog: long rooms scroll here. */
export const people = style({ maxHeight: toRem(220), overflowY: 'auto', margin: `0 ${toRem(-8)}` });

export const person = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(12),
    width: '100%',
    minHeight: toRem(44),
    padding: `${toRem(4)} ${toRem(8)}`,
    borderRadius: toRem(8),
    color: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
    '@media': {
      '(pointer: coarse)': { minHeight: toRem(56), padding: `${toRem(8)} ${toRem(16)}` },
    },
    selectors: { '&:hover': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

export const personName = style({
  flexGrow: 1,
  minWidth: 0,
  fontSize: toRem(15),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
});

export const check = style({
  boxSizing: 'border-box',
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(20),
  height: toRem(20),
  borderRadius: toRem(5),
  border: `${toRem(2)} solid ${phoneFieldLine}`,
  color: 'transparent',
  selectors: {
    [`${person}[aria-checked=true] &`]: {
      borderColor: color.Primary.Main,
      backgroundColor: color.Primary.Main,
      color: color.Primary.OnMain,
    },
  },
});

/** The form is longer than the screen, and its actions stay in reach. */
export const footer = style({
  position: 'sticky',
  // The padding of the sheet and of the form.
  bottom: toRem(-8),
  marginBottom: toRem(-16),
  padding: `${toRem(8)} 0`,
  backgroundColor: color.Surface.Container,
});
