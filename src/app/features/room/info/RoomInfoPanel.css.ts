import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { MOTION_OK, Pressable, duration, easing } from '../../../styles/Motion.css';

const muted = `color-mix(in srgb, ${color.Background.OnContainer} 72%, transparent)`;
const line = `${config.borderWidth.B300} solid ${color.Background.ContainerLine}`;

export const Panel = style({
  display: 'flex',
  flexDirection: 'column',
  flexShrink: 0,
  width: toRem(328),
  maxWidth: '100vw',
  minHeight: 0,
  backgroundColor: color.Background.Container,
  color: color.Background.OnContainer,
});

export const Header = style({
  display: 'flex',
  alignItems: 'center',
  gap: config.space.S100,
  flexShrink: 0,
  height: toRem(54),
  padding: `0 ${toRem(10)} 0 ${toRem(8)}`,
  borderBottom: line,
});

export const Tabs = style({ display: 'flex', flexGrow: 1, minWidth: 0, alignSelf: 'stretch' });

export const Tab = style([
  DefaultReset,
  FocusOutline,
  {
    position: 'relative',
    flexShrink: 0,
    padding: `0 ${toRem(10)}`,
    borderRadius: toRem(8),
    color: muted,
    fontSize: toRem(14),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W500,
    cursor: 'pointer',
    '::after': {
      content: '""',
      position: 'absolute',
      left: toRem(10),
      right: toRem(10),
      bottom: 0,
      height: toRem(2),
      borderRadius: toRem(2),
      backgroundColor: color.Primary.Main,
      opacity: 0,
      transform: 'scaleX(0.6)',
    },
    selectors: {
      '&:hover, &[aria-selected=true]': { color: color.Background.OnContainer },
      '&[aria-selected=true]::after': { opacity: 1, transform: 'none' },
    },
    '@media': {
      [MOTION_OK]: {
        transition: `color ${duration.Fast} ${easing.Standard}`,
        '::after': {
          transition: `opacity ${duration.Fast} ${easing.Standard}, transform ${duration.Base} ${easing.Standard}`,
        },
      },
    },
  },
]);

export const Body = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S500,
  padding: config.space.S400,
});

export const QuickActions = style({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: config.space.S200,
});

export const QuickAction = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  {
    display: 'flex',
    alignItems: 'center',
    gap: config.space.S200,
    minWidth: 0,
    height: toRem(40),
    padding: `0 ${toRem(10)}`,
    borderRadius: toRem(8),
    border: line,
    backgroundColor: color.Surface.Container,
    color: color.Surface.OnContainer,
    fontSize: toRem(14),
    lineHeight: toRem(20),
    cursor: 'pointer',
    selectors: {
      '&:hover': { backgroundColor: color.Surface.ContainerHover },
      '&[aria-pressed=true]': {
        backgroundColor: color.Primary.Container,
        borderColor: color.Primary.ContainerLine,
        color: color.Primary.OnContainer,
      },
    },
  },
]);

export const QuickActionLabel = style({
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const Section = style({ display: 'flex', flexDirection: 'column', gap: toRem(6) });

export const SectionTitle = style({
  margin: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: config.fontWeight.W600,
});

export const Paragraph = style({
  margin: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-wrap',
});

export const Muted = style({
  margin: 0,
  color: muted,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontVariantNumeric: 'tabular-nums',
  overflowWrap: 'anywhere',
});

export const Statement = style({
  display: 'flex',
  gap: config.space.S200,
  margin: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const Facts = style({ margin: `${toRem(4)} 0 0` });

export const Fact = style({
  padding: `${toRem(10)} 0`,
  borderTop: line,
});

export const FactLabel = style({ color: muted, fontSize: toRem(12), lineHeight: toRem(16) });

export const FactText = style({
  margin: `${toRem(2)} 0 0`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
});

export const FactCopy = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: toRem(8),
  margin: 0,
});

export const Failed = style({
  margin: 0,
  padding: `${config.space.S200} ${config.space.S400} 0`,
  color: color.Critical.Main,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const List = style({ listStyle: 'none', margin: 0, padding: config.space.S200 });

export const Row = style({ position: 'relative', display: 'flex' });

export const RowButton = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'flex-start',
    gap: config.space.S300,
    width: '100%',
    minWidth: 0,
    padding: `${toRem(10)} ${toRem(8)}`,
    borderRadius: toRem(10),
    color: 'inherit',
    textAlign: 'left',
    selectors: {
      '&:not(:disabled)': { cursor: 'pointer' },
      '&:hover:not(:disabled)': { backgroundColor: color.Background.ContainerHover },
      '&:active:not(:disabled)': { backgroundColor: color.Background.ContainerActive },
    },
    '@media': {
      [MOTION_OK]: { transition: `background-color ${duration.Fast} ${easing.Standard}` },
    },
  },
]);

export const RowContent = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(2),
  flexGrow: 1,
  minWidth: 0,
});

export const RowHead = style({
  display: 'flex',
  alignItems: 'baseline',
  gap: config.space.S200,
  minWidth: 0,
  paddingRight: toRem(28),
});

export const RowTitle = style({
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: config.fontWeight.W600,
});

export const RowText = style({
  display: '-webkit-box',
  WebkitLineClamp: 3,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  fontSize: toRem(14),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
});

export const RowIcon = style({ display: 'flex', paddingTop: toRem(2), color: muted });

/** Shown on hover and focus; always there for fingers. */
export const RowAction = style({
  position: 'absolute',
  top: toRem(6),
  right: toRem(6),
  opacity: 0,
  selectors: {
    [`${Row}:hover &, ${Row}:focus-within &`]: { opacity: 1 },
  },
  '@media': { '(hover: none)': { opacity: 1 } },
});

export const RowLoading = style({
  display: 'flex',
  justifyContent: 'center',
  padding: config.space.S400,
});

export const More = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  {
    display: 'block',
    width: `calc(100% - ${toRem(32)})`,
    minHeight: toRem(40),
    margin: `0 ${toRem(16)} ${toRem(16)}`,
    borderRadius: toRem(8),
    color: color.Primary.Main,
    fontSize: toRem(14),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W600,
    textAlign: 'center',
    cursor: 'pointer',
    selectors: { '&:hover': { backgroundColor: color.Background.ContainerHover } },
  },
]);

export const Empty = style({
  padding: `${config.space.S500} ${config.space.S400}`,
});

export const EmptyTitle = style({
  margin: `0 0 ${toRem(4)}`,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  fontWeight: config.fontWeight.W600,
});
