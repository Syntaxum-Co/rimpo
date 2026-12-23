import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { Phone } from './Day.css';

const muted = `color-mix(in srgb, ${color.Surface.OnContainer} 72%, ${color.Surface.Container})`;
const fieldLine = `color-mix(in srgb, ${color.Surface.OnContainer} 52%, ${color.Surface.Container})`;
const line = `${toRem(1)} solid color-mix(in srgb, ${color.Surface.OnContainer} 12%, ${
  color.Surface.Container
})`;
const phone = `${Phone} &`;
const ellipsis = { overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' } as const;

export const Columns = style({ display: 'flex', flexGrow: 1, minHeight: 0 });
export const List = style({
  display: 'flex',
  flexDirection: 'column',
  flexShrink: 0,
  width: toRem(280),
  overflowY: 'auto',
  padding: toRem(8),
  borderInlineEnd: line,
  '@media': { '(max-width: 1080px)': { width: toRem(208) } },
  selectors: {
    [phone]: {
      flex: '1 1 0',
      width: '100%',
      minHeight: 0,
      border: 'none',
      padding: `${toRem(8)} ${toRem(8)} var(--day-end, 0px)`,
    },
  },
});
export const ListHead = style({
  display: 'flex',
  alignItems: 'center',
  flexShrink: 0,
  height: toRem(48),
  padding: `0 ${toRem(4)} 0 ${toRem(8)}`,
});
export const ListTitle = style({
  flexGrow: 1,
  margin: 0,
  fontSize: toRem(17),
  lineHeight: toRem(24),
  fontWeight: config.fontWeight.W600,
});
export const Items = style({ listStyle: 'none', margin: 0, padding: 0 });
export const Item = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'block',
    boxSizing: 'border-box',
    width: '100%',
    textAlign: 'start',
    marginBottom: toRem(2),
    padding: `${toRem(9)} ${toRem(10)}`,
    borderRadius: toRem(10),
    color: 'inherit',
    textDecoration: 'none',
    cursor: 'pointer',
    selectors: {
      '&:hover': { backgroundColor: color.Surface.ContainerHover },
      '&[aria-current="page"]': {
        backgroundColor: color.Primary.Container,
        color: color.Primary.OnContainer,
      },
      [phone]: { padding: `${toRem(12)} ${toRem(10)}` },
    },
  },
]);
export const ItemHead = style({ display: 'flex', alignItems: 'baseline', gap: toRem(8) });
export const ItemTitle = style({
  ...ellipsis,
  flexGrow: 1,
  minWidth: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: config.fontWeight.W600,
  selectors: { [phone]: { fontSize: toRem(16), lineHeight: toRem(22) } },
});
export const ItemWhen = style({
  flexShrink: 0,
  color: muted,
  fontSize: toRem(12),
  lineHeight: toRem(18),
  fontVariantNumeric: 'tabular-nums',
  selectors: { '[aria-current="page"] &': { color: 'inherit' } },
});
export const ItemText = style({
  ...ellipsis,
  display: 'block',
  color: muted,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  selectors: {
    '[aria-current="page"] &': { color: 'inherit' },
    [phone]: { fontSize: toRem(14), lineHeight: toRem(20) },
  },
});
export const ItemTextWrap = style({ whiteSpace: 'normal' });
/** The conversation with oneself, after the pages. */
export const Kept = style({ marginTop: toRem(8), paddingTop: toRem(8), borderTop: line });

export const Editor = style({
  display: 'flex',
  flexDirection: 'column',
  flexGrow: 1,
  minWidth: 0,
  minHeight: 0,
});
export const Bar = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(4),
  flexShrink: 0,
  minHeight: toRem(56),
  padding: `0 ${toRem(16)} 0 ${toRem(24)}`,
  borderBottom: line,
  selectors: { [phone]: { padding: `0 ${toRem(4)}` } },
});
export const State = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  flexGrow: 1,
  minWidth: 0,
  margin: 0,
  color: muted,
  fontSize: toRem(13),
  lineHeight: toRem(18),
});
export const StateFailed = style({ color: color.Critical.Main });
export const Paper = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  padding: `${toRem(28)} ${toRem(40)} ${toRem(60)}`,
  '@media': { '(max-width: 1080px)': { paddingInline: toRem(24) } },
  selectors: { [phone]: { padding: `${toRem(8)} ${toRem(20)} ${toRem(40)}` } },
});
export const Width = style({ maxWidth: toRem(680) });
export const Title = style({
  display: 'block',
  width: '100%',
  margin: `0 0 ${toRem(10)}`,
  padding: 0,
  border: 'none',
  outline: 'none',
  background: 'none',
  resize: 'none',
  overflow: 'hidden',
  color: 'inherit',
  font: 'inherit',
  fontSize: toRem(26),
  lineHeight: toRem(34),
  fontWeight: 650,
  letterSpacing: '-0.02em',
  selectors: { '&::placeholder': { color: muted, opacity: 1 } },
});
export const Text = style({
  outline: 'none',
  minHeight: toRem(200),
  fontSize: toRem(16),
  lineHeight: toRem(26),
  overflowWrap: 'anywhere',
});
export const Paragraph = style({ margin: 0, padding: `${toRem(2)} 0` });
export const Heading = style({
  margin: `${toRem(16)} 0 ${toRem(4)}`,
  fontSize: toRem(18),
  lineHeight: toRem(25),
  fontWeight: config.fontWeight.W600,
});
export const Bullet = style({
  position: 'relative',
  padding: `${toRem(2)} 0 ${toRem(2)} ${toRem(28)}`,
  selectors: {
    '&::before': {
      content: '""',
      position: 'absolute',
      left: toRem(8),
      top: toRem(12),
      width: toRem(6),
      height: toRem(6),
      borderRadius: '50%',
      backgroundColor: 'currentColor',
    },
  },
});
export const Check = style({
  position: 'relative',
  padding: `${toRem(2)} 0 ${toRem(2)} ${toRem(28)}`,
});
export const CheckDone = style({ color: muted, textDecoration: 'line-through' });
export const Box = style([
  DefaultReset,
  FocusOutline,
  {
    position: 'absolute',
    left: toRem(-4),
    top: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: toRem(28),
    height: toRem(30),
    borderRadius: toRem(6),
    cursor: 'pointer',
    userSelect: 'none',
    selectors: {
      // The target is larger than the square, without moving the words.
      [`${phone}::before`]: {
        content: '""',
        position: 'absolute',
        inset: `${toRem(-4)} ${toRem(-10)}`,
      },
    },
  },
]);
export const BoxMark = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(18),
  height: toRem(18),
  border: `${toRem(1.75)} solid ${fieldLine}`,
  borderRadius: toRem(5),
  color: color.Primary.OnMain,
  selectors: {
    '[aria-checked="true"] > &': {
      borderColor: color.Primary.Main,
      backgroundColor: color.Primary.Main,
    },
  },
});
export const Tools = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(2),
  flexShrink: 0,
  padding: `${toRem(8)} ${toRem(32)}`,
  borderTop: line,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  '@media': { '(max-width: 1080px)': { paddingInline: toRem(16) } },
  selectors: {
    [phone]: { padding: `${toRem(4)} ${toRem(4)} calc(${toRem(4)} + var(--phone-bottom, 0px))` },
  },
});
export const ToolsEnd = style({ marginInlineStart: 'auto' });
export const Empty = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  flexGrow: 1,
  minWidth: 0,
  padding: toRem(24),
  textAlign: 'center',
});
export const EmptyText = style({ paddingInline: toRem(10) });
