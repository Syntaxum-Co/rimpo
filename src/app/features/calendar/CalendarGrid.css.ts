import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { phoneRaised } from '../../styles/phoneTokens.css';

const TOUCH = '(pointer: coarse)';
const EDGE = toRem(16);
const muted = `color-mix(in srgb, ${color.Surface.OnContainer} 72%, ${color.Surface.Container})`;
const line = `${toRem(1)} solid color-mix(in srgb, ${color.Surface.OnContainer} 12%, ${
  color.Surface.Container
})`;
/** Where the names of the hours are. */
export const GUTTER = toRem(60);
/**
 * A day of the phone's week: room for the start of a title, also of two side by side.
 * Three of them fill the screen, so none is cut at the end of the week either.
 */
export const DAY_WIDTH = `max(${toRem(98)}, (100vw - ${GUTTER}) / 3)`;
/** One hour, tall enough for a title and a time. */
export const HOUR_PX = 52;

/** Views of the calendar fill the screen, and only the hours scroll. */
export const Fill = style({
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  minHeight: 0,
});

/** Where the hours don't fit, on a small phone or with large text, the view scrolls as well. */
export const FillPhone = style({ overflowY: 'auto', overscrollBehavior: 'contain' });

/** Scrolls as a whole, over the phone's floating bar. */
export const ListFill = style({
  boxSizing: 'border-box',
  width: '100%',
  height: '100%',
  overflowY: 'auto',
  // Lines of a readable width beside the edge, and the scroll bar at the other one.
  padding: `0 max(0px, calc(100% - ${toRem(720)})) max(${toRem(24)}, var(--day-end, 0px)) 0`,
});

export const Toolbar = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: toRem(8),
  padding: `${toRem(12)} ${EDGE} ${toRem(8)}`,
  '@media': { [TOUCH]: { padding: `${toRem(4)} ${EDGE}` } },
});

export const Views = style({
  display: 'flex',
  flexShrink: 0,
  padding: toRem(3),
  borderRadius: toRem(10),
  backgroundColor: color.SurfaceVariant.Container,
  '@media': {
    // Beside one button on a phone.
    [TOUCH]: {
      flex: '1 1 0',
      minWidth: `calc(100% - ${toRem(56)})`,
      borderRadius: toRem(27),
      backgroundColor: phoneRaised,
    },
  },
});

export const View = style([
  DefaultReset,
  FocusOutline,
  {
    flexGrow: 1,
    minHeight: toRem(30),
    padding: `0 ${toRem(14)}`,
    borderRadius: toRem(8),
    color: color.SurfaceVariant.OnContainer,
    fontSize: toRem(14),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W500,
    textAlign: 'center',
    cursor: 'pointer',
    '@media': {
      [TOUCH]: { flexBasis: 0, minHeight: toRem(48), borderRadius: toRem(24), padding: 0 },
    },
    selectors: {
      '&[aria-checked="true"]': {
        backgroundColor: color.Primary.Container,
        color: color.Primary.OnContainer,
        fontWeight: config.fontWeight.W600,
      },
    },
  },
]);

export const Range = style({
  display: 'flex',
  flexGrow: 1,
  alignItems: 'center',
  minWidth: 0,
  gap: toRem(4),
  '@media': { [TOUCH]: { flexBasis: '100%' } },
});

export const RangeName = style({
  flexGrow: 1,
  minWidth: 0,
  margin: 0,
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: config.fontWeight.W600,
  overflowWrap: 'anywhere',
});

export const Tool = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    minWidth: toRem(34),
    minHeight: toRem(34),
    borderRadius: toRem(8),
    color: 'inherit',
    fontSize: toRem(14),
    fontWeight: config.fontWeight.W600,
    cursor: 'pointer',
    '@media': { [TOUCH]: { minWidth: toRem(48), minHeight: toRem(48), borderRadius: toRem(24) } },
    selectors: { '&:hover': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

export const TodayTool = style({ padding: `0 ${toRem(10)}`, color: color.Primary.Main });

/* The hours of a day or a week. */

export const Hours = style([
  FocusOutline,
  { flexGrow: 1, minHeight: toRem(240), overflow: 'auto', overscrollBehavior: 'contain' },
]);

/** Goes on under the phone's floating bar, and its last hour can be brought over it. */
export const HoursPhone = style({
  minHeight: `calc(${toRem(160)} + var(--day-end, 0px))`,
  paddingBottom: 'var(--day-end, 0px)',
  overscrollBehavior: 'auto',
});

/** The days stay above their hours. */
export const Heads = style({
  position: 'sticky',
  top: 0,
  zIndex: 3,
  display: 'grid',
  backgroundColor: color.Surface.Container,
  borderBottom: line,
  // The phone's screens have the background's color.
  '@media': { [TOUCH]: { backgroundColor: color.Background.Container } },
});

export const Columns = style({
  position: 'relative',
  display: 'grid',
  height: toRem(24 * HOUR_PX),
});

export const Head = style([
  DefaultReset,
  {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    minWidth: 0,
    padding: `${toRem(4)} 0`,
    color: 'inherit',
    fontSize: toRem(12),
    lineHeight: toRem(18),
  },
]);

export const HeadButton = style([
  FocusOutline,
  {
    cursor: 'pointer',
    borderRadius: toRem(8),
    '@media': { [TOUCH]: { minHeight: toRem(48) } },
    selectors: { '&:hover': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

export const HeadName = style({ color: muted });

export const DayNumber = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: toRem(28),
  height: toRem(28),
  borderRadius: toRem(14),
  fontSize: toRem(15),
  fontWeight: config.fontWeight.W600,
  fontVariantNumeric: 'tabular-nums',
});

export const DayNumberToday = style({
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
});

export const WholeName = style({
  padding: `${toRem(4)} ${toRem(3)} 0 0`,
  fontSize: toRem(11),
  lineHeight: toRem(14),
  color: muted,
  textAlign: 'right',
  overflowWrap: 'anywhere',
});

export const Whole = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(2),
  minWidth: 0,
  padding: toRem(2),
  // Many of them leave room for the hours.
  '@media': { [TOUCH]: { maxHeight: toRem(152), overflowY: 'auto' } },
});
export const BlockWhole = style({
  flexShrink: 0,
  '@media': { [TOUCH]: { minHeight: toRem(48) } },
});

export const HourNames = style({ position: 'relative' });

/** The hours stay at the side of a week that goes on sideways. */
export const Corner = style({
  position: 'sticky',
  left: 0,
  zIndex: 2,
  backgroundColor: color.Surface.Container,
  '@media': { [TOUCH]: { backgroundColor: color.Background.Container } },
});

export const HourName = style({
  position: 'absolute',
  right: toRem(8),
  transform: 'translateY(-50%)',
  fontSize: toRem(11),
  lineHeight: toRem(14),
  color: muted,
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
});

export const Column = style({
  position: 'relative',
  minWidth: 0,
  borderLeft: line,
  backgroundImage: `linear-gradient(to bottom, color-mix(in srgb, ${
    color.Surface.OnContainer
  } 12%, ${color.Surface.Container}) ${toRem(1)}, transparent ${toRem(1)})`,
  backgroundSize: `100% ${toRem(HOUR_PX)}`,
});

/** An empty place makes an appointment. */
export const ColumnOpen = style({ cursor: 'cell' });

export const NowLine = style({
  position: 'absolute',
  left: 0,
  right: 0,
  // Under the events, whose words it would strike through; only its dot is over them.
  height: toRem(2),
  backgroundColor: color.Critical.Main,
  pointerEvents: 'none',
  selectors: {
    '&::before': {
      content: '""',
      position: 'absolute',
      zIndex: 2,
      left: toRem(-4),
      top: toRem(-3),
      width: toRem(8),
      height: toRem(8),
      borderRadius: toRem(4),
      backgroundColor: color.Critical.Main,
    },
  },
});

/* An event in any of the grids. The line at its start is the one of the list. */

export const Block = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'block',
    boxSizing: 'border-box',
    width: '100%',
    minWidth: 0,
    padding: `${toRem(2)} ${toRem(4)}`,
    borderLeft: `${toRem(3)} solid ${color.Primary.Main}`,
    borderRadius: toRem(4),
    backgroundColor: color.Primary.Container,
    color: color.Primary.OnContainer,
    fontSize: toRem(12),
    lineHeight: toRem(16),
    textAlign: 'left',
    overflow: 'hidden',
    cursor: 'pointer',
    selectors: { '&:hover': { backgroundColor: color.Primary.ContainerHover } },
  },
]);

export const BlockPlaced = style({
  position: 'absolute',
  zIndex: 1,
  // Neighbours stay apart whatever is behind them.
  boxShadow: `0 0 0 ${toRem(1)} ${color.Surface.Container}`,
});

export const BlockFree = style({
  borderLeftColor: muted,
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
  '@media': { [TOUCH]: { backgroundColor: phoneRaised } },
  selectors: { '&:hover': { backgroundColor: color.SurfaceVariant.ContainerHover } },
});

/** The day's tasks, which have no hour. */
export const BlockTasks = style({
  borderLeftColor: 'transparent',
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
  '@media': { [TOUCH]: { backgroundColor: phoneRaised } },
  selectors: { '&:hover': { backgroundColor: color.SurfaceVariant.ContainerHover } },
});

export const BlockIcon = style({ marginInlineEnd: toRem(4), verticalAlign: toRem(-3) });

export const BlockTentative = style({ borderLeftStyle: 'dashed' });

export const BlockOver = style({ opacity: 0.72 });

export const BlockTitle = style({
  display: 'block',
  fontWeight: config.fontWeight.W600,
  overflow: 'hidden',
  overflowWrap: 'anywhere',
});

export const OneLine = style({ whiteSpace: 'nowrap', textOverflow: 'ellipsis' });

/* A month. */

export const Month = style({
  display: 'flex',
  flexDirection: 'column',
  flexGrow: 1,
  minHeight: toRem(320),
});

export const Weekdays = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  padding: `${toRem(4)} 0`,
  fontSize: toRem(12),
  lineHeight: toRem(18),
  color: muted,
  textAlign: 'center',
});

export const Weeks = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  gridAutoRows: 'minmax(0, 1fr)',
  flexGrow: 1,
  minHeight: 0,
  borderTop: line,
});

export const Cell = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: toRem(2),
    minWidth: 0,
    minHeight: toRem(52),
    padding: toRem(3),
    borderBottom: line,
    borderRight: line,
    color: 'inherit',
    textAlign: 'left',
    overflow: 'hidden',
    cursor: 'pointer',
    selectors: {
      '&:hover': { backgroundColor: color.Surface.ContainerHover },
      '&:nth-child(7n)': { borderRight: 'none' },
    },
  },
]);

export const CellDay = style({ display: 'flex', justifyContent: 'center', flexShrink: 0 });

export const CellOther = style({ color: muted });
export const NumberOther = style({ fontWeight: config.fontWeight.W400 });

/** In a month an event is one line, and the day is what opens. */
export const Chip = style({
  display: 'block',
  flexShrink: 0,
  padding: `0 ${toRem(4)}`,
  borderRadius: toRem(4),
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
  fontSize: toRem(12),
  lineHeight: toRem(18),
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
});

export const ChipFree = style({
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
});

export const Hidden = style({
  padding: `0 ${toRem(4)}`,
  fontSize: toRem(12),
  lineHeight: toRem(18),
  color: muted,
});

/* The phone's month, over what the chosen day has. */

export const MonthDays = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  flexShrink: 0,
  padding: `0 ${toRem(8)}`,
});

export const MonthWeekday = style({
  overflow: 'hidden',
  fontSize: toRem(12),
  lineHeight: toRem(20),
  color: muted,
  textAlign: 'center',
});

export const MonthDay = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    minWidth: 0,
    height: toRem(48),
    borderRadius: toRem(12),
    color: color.Surface.OnContainer,
    cursor: 'pointer',
    selectors: { '&[data-other="true"]': { color: muted } },
  },
]);

/** Chosen and today as in the week over a day (`WeekNumber`). */
export const MonthNumber = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  width: toRem(34),
  height: toRem(34),
  borderRadius: '50%',
  fontSize: toRem(16),
  fontWeight: config.fontWeight.W600,
  fontVariantNumeric: 'tabular-nums',
  selectors: {
    '[data-other="true"] > &': { fontWeight: config.fontWeight.W400 },
    '[aria-current="date"] > &': { color: color.Primary.Main },
    '[aria-pressed="true"] > &': {
      backgroundColor: color.Primary.Main,
      color: color.Primary.OnMain,
    },
  },
});

export const Dots = style({ display: 'flex', gap: toRem(3), paddingTop: toRem(2) });

const dot = { width: toRem(6), height: toRem(6), borderRadius: toRem(3) } as const;
export const Dot = style({ ...dot, backgroundColor: color.Primary.Main });
export const DotFree = style({ backgroundColor: muted });
/** Tasks due: open like the circle that marks one done. */
export const DotTask = style({
  ...dot,
  boxSizing: 'border-box',
  border: `${toRem(1.5)} solid ${muted}`,
});

/** The name of the chosen day, and the way to its hours. */
export const DayHead = style({
  display: 'flex',
  alignItems: 'center',
  minHeight: toRem(48),
  padding: `${toRem(4)} ${toRem(4)} 0 ${EDGE}`,
});
export const DayName = style({
  flexGrow: 1,
  minWidth: 0,
  margin: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: config.fontWeight.W600,
  color: color.Primary.Main,
});
