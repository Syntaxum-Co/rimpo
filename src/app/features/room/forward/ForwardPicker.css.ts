import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { IconNudge, Pressable, RiseIn } from '../../../styles/Motion.css';

const TOUCH = '(pointer: coarse)';

export const Picker = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S300,
  minHeight: 0,
  padding: `${config.space.S200} ${config.space.S400} ${config.space.S400}`,
});

export const Preview = style({
  margin: 0,
  padding: `${toRem(8)} ${toRem(12)}`,
  borderRadius: toRem(8),
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  overflowWrap: 'anywhere',
  flexShrink: 0,
});

export const Search = style({ flexShrink: 0 });

export const Options = style({
  overflowY: 'auto',
  height: `min(${toRem(320)}, 45vh)`,
  margin: `0 ${toRem(-8)}`,
});

export const Option = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    gap: config.space.S300,
    width: '100%',
    minHeight: toRem(48),
    padding: `${toRem(6)} ${toRem(8)}`,
    borderRadius: toRem(8),
    color: 'inherit',
    textAlign: 'left',
    fontSize: toRem(15),
    lineHeight: toRem(20),
    cursor: 'pointer',
    selectors: {
      '&:hover:not(:disabled)': { backgroundColor: color.Surface.ContainerHover },
      '&[aria-checked=true]': { backgroundColor: color.Primary.Container },
      '&:disabled': { opacity: 0.55, cursor: 'not-allowed' },
    },
  },
]);

export const OptionName = style({
  flexGrow: 1,
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const OptionNote = style({
  flexShrink: 0,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  opacity: config.opacity.P300,
});

export const OptionMark = style({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(20),
  height: toRem(20),
  borderRadius: '50%',
  border: `${toRem(1.5)} solid ${color.SurfaceVariant.ContainerLine}`,
});

export const OptionMarkOn = style({
  borderColor: color.Primary.Main,
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
});

export const Empty = style({
  margin: 0,
  padding: config.space.S500,
  textAlign: 'center',
  opacity: config.opacity.P300,
});

export const Footer = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S300,
  flexShrink: 0,
});

export const Warning = style([
  RiseIn,
  {
    display: 'flex',
    gap: config.space.S200,
    margin: 0,
    padding: toRem(12),
    borderRadius: toRem(8),
    backgroundColor: color.Warning.Container,
    color: color.Warning.OnContainer,
    fontSize: toRem(14),
    lineHeight: toRem(20),
    overflowWrap: 'anywhere',
  },
]);

export const Failed = style({
  margin: 0,
  color: color.Critical.Main,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const Send = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  IconNudge,
  {
    minHeight: toRem(40),
    padding: `0 ${config.space.S400}`,
    borderRadius: toRem(8),
    backgroundColor: color.Primary.Main,
    color: color.Primary.OnMain,
    fontSize: toRem(15),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W600,
    textAlign: 'center',
    cursor: 'pointer',
    '@media': { [TOUCH]: { minHeight: toRem(48), borderRadius: toRem(24) } },
    selectors: {
      '&:hover:not(:disabled)': { backgroundColor: color.Primary.MainHover },
      '&:disabled': { opacity: config.opacity.Disabled, cursor: 'not-allowed' },
    },
  },
]);
