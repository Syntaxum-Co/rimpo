import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { phoneMuted } from '../../styles/phoneTokens.css';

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

export const picker = style({ padding: `${toRem(4)} ${EDGE} ${toRem(8)}` });

export const pickerError = style({
  margin: `${toRem(12)} 0 0`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: color.Critical.Main,
});

export const summary = style({
  minHeight: toRem(20),
  margin: 0,
  padding: `${toRem(10)} ${EDGE} ${toRem(14)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const error = style({ color: color.Critical.Main });
