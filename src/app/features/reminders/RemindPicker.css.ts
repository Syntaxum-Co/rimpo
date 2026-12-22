import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { IconNudge, Pressable } from '../../styles/Motion.css';
import { phoneFieldLine, phoneMuted } from '../../styles/phoneTokens.css';

/* Shared by the phone's sheet and the desktop's dialog; `touch` on the root gives 48 dp targets. */

export const touch = style({});

const EDGE = toRem(16);

export const root = style({
  display: 'flex',
  flexDirection: 'column',
  paddingBottom: toRem(12),
  selectors: { [`&${touch}`]: { paddingBottom: 0 } },
});

export const intro = style({
  margin: 0,
  padding: `0 ${EDGE} ${toRem(8)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const current = style({
  display: 'block',
  fontWeight: config.fontWeight.W600,
  color: color.Surface.OnContainer,
});

export const row = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(16),
    width: '100%',
    minHeight: toRem(40),
    padding: `${toRem(8)} ${EDGE}`,
    color: 'inherit',
    fontSize: toRem(15),
    lineHeight: toRem(20),
    textAlign: 'left',
    cursor: 'pointer',
    selectors: {
      '&:hover': { backgroundColor: color.Surface.ContainerHover },
      '&:active': { backgroundColor: color.Surface.ContainerActive },
      '&[aria-disabled=true]': { opacity: config.opacity.Disabled },
      [`${touch} &`]: { minHeight: toRem(52), fontSize: toRem(16), lineHeight: toRem(22) },
      [`${touch} &:hover:not(:active)`]: { backgroundColor: 'transparent' },
    },
  },
]);

export const rowLabel = style({ flexGrow: 1, minWidth: 0, overflowWrap: 'anywhere' });

export const rowTime = style({
  flexShrink: 0,
  fontSize: toRem(14),
  color: phoneMuted,
  fontVariantNumeric: 'tabular-nums',
});

/** What ends the reminder, under the only line. */
export const last = style({
  marginTop: toRem(8),
  paddingTop: toRem(8),
  borderTop: `${toRem(1)} solid ${color.Surface.ContainerLine}`,
});

export const critical = style({ color: color.Critical.Main });

export const fields = style({
  display: 'flex',
  gap: toRem(12),
  padding: `${toRem(4)} ${EDGE} 0`,
});

export const field = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(6),
  minWidth: 0,
  flex: '3 1 0',
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: config.fontWeight.W600,
});

export const timeField = style({ flexGrow: 2 });

export const input = style({
  boxSizing: 'border-box',
  width: '100%',
  minWidth: 0,
  height: toRem(40),
  padding: `0 ${toRem(12)}`,
  borderRadius: toRem(8),
  border: `${toRem(1.5)} solid ${phoneFieldLine}`,
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  fontSize: toRem(15),
  fontWeight: config.fontWeight.W400,
  outline: 'none',
  selectors: {
    '&:focus': { borderColor: color.Primary.Main },
    // The browser draws the field's own icon and calendar.
    'body.dark-theme &, body.butter-theme &': { colorScheme: 'dark' },
    '&[aria-invalid=true]': { borderColor: color.Critical.Main },
    [`${touch} &`]: { height: toRem(56), borderRadius: toRem(14), fontSize: toRem(16) },
  },
});

/** The chosen time in words, or what is wrong with it: one line, so the buttons stay put. */
export const summary = style({
  minHeight: toRem(20),
  margin: 0,
  padding: `${toRem(10)} ${EDGE} ${toRem(14)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const error = style({ color: color.Critical.Main });

export const actions = style({
  display: 'flex',
  justifyContent: 'flex-end',
  flexWrap: 'wrap',
  gap: toRem(8),
  padding: `0 ${EDGE} ${toRem(4)}`,
  selectors: { [`${touch} &`]: { paddingBottom: toRem(8) } },
});

const button = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  IconNudge,
  {
    minHeight: toRem(36),
    padding: `0 ${toRem(16)}`,
    borderRadius: toRem(8),
    fontSize: toRem(14),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W600,
    cursor: 'pointer',
    selectors: {
      '&[aria-disabled=true]': { opacity: config.opacity.Disabled, cursor: 'not-allowed' },
      [`${touch} &`]: { minHeight: toRem(48), borderRadius: toRem(24), fontSize: toRem(15) },
    },
  },
]);

export const cancel = style([
  button,
  {
    color: color.Primary.Main,
    selectors: { '&:hover': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

export const submit = style([
  button,
  {
    backgroundColor: color.Primary.Main,
    color: color.Primary.OnMain,
    selectors: {
      '&:hover:not([aria-disabled=true])': { backgroundColor: color.Primary.MainHover },
    },
  },
]);
