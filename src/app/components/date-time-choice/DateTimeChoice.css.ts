import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { Pressable } from '../../styles/Motion.css';
import { phoneFieldLine, phoneMuted } from '../../styles/phoneTokens.css';

const TOUCH = '(pointer: coarse)';

/** Rows reach both edges of what holds them; it has `S400` of padding at its sides. */
export const Presets = style({ margin: `0 calc(-1 * ${config.space.S400})` });

export const Preset = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: config.space.S300,
    width: '100%',
    minHeight: toRem(48),
    padding: `${toRem(6)} ${config.space.S400}`,
    color: 'inherit',
    textAlign: 'left',
    fontSize: toRem(15),
    lineHeight: toRem(20),
    cursor: 'pointer',
    '@media': { [TOUCH]: { minHeight: toRem(56), fontSize: toRem(16) } },
    selectors: {
      '&:hover:not(:disabled)': { backgroundColor: color.Surface.ContainerHover },
      '&:active:not(:disabled)': { backgroundColor: color.Surface.ContainerActive },
      '&:disabled': { opacity: 0.55 },
    },
  },
]);

export const PresetTime = style({
  flexShrink: 0,
  display: 'flex',
  color: phoneMuted,
  fontSize: toRem(14),
  fontVariantNumeric: 'tabular-nums',
});

export const Picker = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S400,
});

export const Month = style({ display: 'flex', alignItems: 'center' });

export const MonthName = style({
  flexGrow: 1,
  margin: 0,
  fontSize: toRem(15),
  lineHeight: toRem(20),
  fontWeight: config.fontWeight.W600,
  selectors: { '&::first-letter': { textTransform: 'uppercase' } },
});

export const MonthButton = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: toRem(36),
    height: toRem(36),
    borderRadius: '50%',
    color: 'inherit',
    cursor: 'pointer',
    '@media': { [TOUCH]: { width: toRem(48), height: toRem(48) } },
    selectors: {
      '&:hover:not(:disabled)': { backgroundColor: color.Surface.ContainerHover },
      '&:disabled': { opacity: 0.35, cursor: 'default' },
    },
  },
]);

export const Grid = style({ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' });

export const Weekday = style({
  paddingBottom: toRem(4),
  color: phoneMuted,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  textAlign: 'center',
});

export const Day = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: toRem(40),
    borderRadius: toRem(20),
    color: 'inherit',
    fontSize: toRem(15),
    fontVariantNumeric: 'tabular-nums',
    cursor: 'pointer',
    '@media': { [TOUCH]: { height: toRem(48), borderRadius: toRem(24) } },
    selectors: {
      '&:hover:not(:disabled)': { backgroundColor: color.Surface.ContainerHover },
      '&:disabled': { opacity: 0.35, cursor: 'default' },
      '&[aria-current=date]': { color: color.Primary.Main, fontWeight: config.fontWeight.W700 },
      '&[aria-pressed=true]': {
        backgroundColor: color.Primary.Main,
        color: color.Primary.OnMain,
        fontWeight: config.fontWeight.W600,
      },
    },
  },
]);

export const Time = style({ display: 'flex', alignItems: 'center', gap: config.space.S200 });

export const TimeLabel = style({
  flexGrow: 1,
  minWidth: 0,
  fontSize: toRem(15),
  lineHeight: toRem(20),
  fontWeight: config.fontWeight.W600,
});

export const TimeZone = style({
  display: 'block',
  color: phoneMuted,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: config.fontWeight.W400,
});

export const TimeSelect = style([
  DefaultReset,
  {
    appearance: 'none',
    flexShrink: 0,
    minWidth: toRem(64),
    height: toRem(40),
    padding: `0 ${toRem(14)}`,
    borderRadius: toRem(8),
    border: `${toRem(1.5)} solid ${phoneFieldLine}`,
    backgroundColor: color.Surface.Container,
    color: color.Surface.OnContainer,
    fontSize: toRem(16),
    fontVariantNumeric: 'tabular-nums',
    textAlign: 'center',
    textAlignLast: 'center',
    cursor: 'pointer',
    '@media': { [TOUCH]: { height: toRem(48), borderRadius: toRem(14) } },
    selectors: {
      '&:focus-visible': { outline: 'none', borderColor: color.Primary.Main },
    },
  },
]);

export const Actions = style({
  display: 'flex',
  justifyContent: 'flex-end',
  flexWrap: 'wrap',
  gap: config.space.S200,
});

const button = {
  minHeight: toRem(40),
  padding: `${toRem(8)} ${config.space.S400}`,
  borderRadius: toRem(8),
  fontSize: toRem(15),
  lineHeight: toRem(20),
  fontWeight: config.fontWeight.W600,
  textAlign: 'center',
  cursor: 'pointer',
  '@media': { [TOUCH]: { minHeight: toRem(48), borderRadius: toRem(24) } },
} as const;

export const Back = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  {
    ...button,
    // Its text, not its padding, starts at the edge.
    marginLeft: `calc(-1 * ${config.space.S400})`,
    color: color.Primary.Main,
    selectors: { '&:hover': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

export const Confirm = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  {
    ...button,
    flexGrow: 1,
    backgroundColor: color.Primary.Main,
    color: color.Primary.OnMain,
    selectors: {
      '&:hover:not(:disabled)': { backgroundColor: color.Primary.MainHover },
      '&:disabled': { opacity: config.opacity.Disabled, cursor: 'default' },
    },
  },
]);
