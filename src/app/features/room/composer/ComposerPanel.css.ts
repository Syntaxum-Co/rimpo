import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { Pressable, RiseIn } from '../../../styles/Motion.css';
import { phoneFieldLine, phoneMuted } from '../../../styles/phoneTokens.css';

/*
 * What the composer opens in a dialog or a sheet: lists, forms and short explanations. One
 * padding at the sides, `S400`, which rows cross so that they reach both edges.
 */
const TOUCH = '(pointer: coarse)';

export const Panel = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S400,
  minHeight: 0,
  padding: `${config.space.S200} ${config.space.S400} ${config.space.S400}`,
});

export const Text = style({
  margin: 0,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  overflowWrap: 'anywhere',
});

export const Note = style({
  margin: 0,
  color: phoneMuted,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  overflowWrap: 'anywhere',
});

export const Waiting = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: toRem(96),
});

export const List = style({
  overflowY: 'auto',
  maxHeight: `min(${toRem(400)}, 50vh)`,
  margin: `0 calc(-1 * ${config.space.S400})`,
});

export const Item = style({ display: 'flex', alignItems: 'center' });

export const Row = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    gap: config.space.S300,
    flexGrow: 1,
    minWidth: 0,
    width: '100%',
    minHeight: toRem(56),
    padding: `${toRem(8)} ${config.space.S400}`,
    color: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
    selectors: {
      '&:hover:not(:disabled)': { backgroundColor: color.Surface.ContainerHover },
      '&:active:not(:disabled)': { backgroundColor: color.Surface.ContainerActive },
    },
  },
]);

export const RowContent = style({ flexGrow: 1, minWidth: 0 });

export const RowTitle = style({
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  fontSize: toRem(15),
  lineHeight: toRem(20),
  fontWeight: config.fontWeight.W500,
});

export const RowNote = style({
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  color: phoneMuted,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const RowMark = style({ display: 'flex', flexShrink: 0, color: phoneMuted });

/** A button at the end of a row, next to the row's own. */
export const RowButton = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: toRem(36),
    height: toRem(36),
    marginRight: config.space.S200,
    borderRadius: '50%',
    color: phoneMuted,
    cursor: 'pointer',
    '@media': { [TOUCH]: { width: toRem(48), height: toRem(48), marginRight: toRem(4) } },
    selectors: { '&:hover': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

/** From edge to edge, between things that do something different. */
export const Separator = style({
  height: toRem(1),
  margin: `0 calc(-1 * ${config.space.S400})`,
  backgroundColor: color.Surface.ContainerLine,
});

export const Bleed = style({ margin: `0 calc(-1 * ${config.space.S400})` });

export const Field = style({ display: 'flex', flexDirection: 'column', gap: toRem(6) });

export const Label = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: config.fontWeight.W600,
});

export const Input = style([
  DefaultReset,
  {
    width: '100%',
    height: toRem(44),
    padding: `0 ${toRem(13)}`,
    borderRadius: toRem(12),
    border: `${toRem(1.5)} solid ${phoneFieldLine}`,
    backgroundColor: 'transparent',
    color: 'inherit',
    fontSize: toRem(16),
    '@media': { [TOUCH]: { height: toRem(48) } },
    selectors: {
      '&:focus-visible': { outline: 'none', borderColor: color.Primary.Main },
    },
  },
]);

export const TextField = style({
  minHeight: toRem(96),
  boxShadow: `inset 0 0 0 ${toRem(1.5)} ${phoneFieldLine}`,
  backgroundColor: 'transparent',
  cursor: 'text',
  selectors: {
    '&&:focus-within': { boxShadow: `inset 0 0 0 ${toRem(1.5)} ${color.Primary.Main}` },
  },
});

export const Actions = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  flexWrap: 'wrap',
  gap: config.space.S200,
});

/** First in the row: its text, not its padding, starts at the edge of the panel. */
export const ActionsStart = style({ margin: `0 auto 0 calc(-1 * ${config.space.S400})` });

const button = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  {
    minHeight: toRem(40),
    padding: `${toRem(8)} ${config.space.S400}`,
    borderRadius: toRem(8),
    fontSize: toRem(15),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W600,
    textAlign: 'center',
    cursor: 'pointer',
    '@media': { [TOUCH]: { minHeight: toRem(48), borderRadius: toRem(24) } },
    selectors: {
      '&:disabled': { opacity: config.opacity.Disabled, cursor: 'default' },
    },
  },
]);

export const Primary = style([
  button,
  {
    backgroundColor: color.Primary.Main,
    color: color.Primary.OnMain,
    selectors: { '&:hover:not(:disabled)': { backgroundColor: color.Primary.MainHover } },
  },
]);

export const Quiet = style([
  button,
  {
    color: color.Primary.Main,
    selectors: { '&:hover:not(:disabled)': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

export const QuietCritical = style([
  button,
  {
    color: color.Critical.Main,
    selectors: { '&:hover:not(:disabled)': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

export const Critical = style([
  button,
  {
    backgroundColor: color.Critical.Main,
    color: color.Critical.OnMain,
    selectors: { '&:hover:not(:disabled)': { backgroundColor: color.Critical.MainHover } },
  },
]);

export const Empty = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: config.space.S200,
  padding: `${config.space.S500} 0 ${config.space.S200}`,
  textAlign: 'center',
});

export const EmptyIcon = style({ color: phoneMuted });

export const EmptyTitle = style({
  margin: 0,
  fontSize: toRem(17),
  lineHeight: toRem(24),
  fontWeight: config.fontWeight.W600,
});

/** Over the message field: what waits to be sent from here, and what was not sent. */
export const Strip = style([
  DefaultReset,
  FocusOutline,
  RiseIn,
  {
    display: 'flex',
    alignItems: 'center',
    gap: config.space.S200,
    width: '100%',
    minHeight: toRem(36),
    padding: `${toRem(4)} ${config.space.S200}`,
    borderRadius: toRem(8),
    color: 'inherit',
    textAlign: 'left',
    fontSize: toRem(14),
    lineHeight: toRem(20),
    '@media': { [TOUCH]: { minHeight: toRem(48) } },
    selectors: {
      'button&': { cursor: 'pointer' },
      'button&:hover': { backgroundColor: color.Surface.ContainerHover },
    },
  },
]);

export const StripText = style({
  flexGrow: 1,
  minWidth: 0,
  overflowWrap: 'anywhere',
});

export const StripTime = style({ flexShrink: 0, color: phoneMuted });

export const StoppedStrip = style({ flexWrap: 'wrap' });

/** Beside the text when there is room, under it when there isn't. */
export const StoppedText = style({ flex: `1 1 ${toRem(220)}` });

export const StoppedQuote = style({
  display: '-webkit-box',
  WebkitLineClamp: 1,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  color: phoneMuted,
});
