import { keyframes, style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { MOTION_OK, duration, easing, FadeIn, Pressable } from '../../styles/Motion.css';
import { phoneRaised } from '../../styles/phoneTokens.css';
import { washHue } from '../../styles/Wash.css';

const muted = `color-mix(in srgb, ${color.Surface.OnContainer} 72%, ${color.Surface.Container})`;
const fieldLine = `color-mix(in srgb, ${color.Surface.OnContainer} 52%, ${color.Surface.Container})`;
const line = `${toRem(1)} solid color-mix(in srgb, ${color.Surface.OnContainer} 12%, ${
  color.Surface.Container
})`;
const nums = 'tabular-nums';
const ellipsis = { overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' } as const;
/** The room the day has beside the rail and the list: below it, one column. */
const NARROW = '(max-width: 1080px)';

/** On the phone's screens, whose targets are larger. */
export const Phone = style({});
const phone = `${Phone} &`;

/* Shared */

export const Muted = style({ color: muted });
export const Cut = style({ ...ellipsis, minWidth: 0 });
export const Hidden = style({
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
});

export const Button = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: toRem(8),
    flexShrink: 0,
    minHeight: toRem(36),
    padding: `0 ${toRem(14)}`,
    borderRadius: toRem(9),
    backgroundColor: color.Primary.Container,
    color: color.Primary.OnContainer,
    fontSize: toRem(14),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W600,
    textAlign: 'center',
    cursor: 'pointer',
    selectors: {
      '&:hover:not(:disabled)': { backgroundColor: color.Primary.ContainerHover },
      '&:disabled': { opacity: 0.6, cursor: 'default' },
      [phone]: {
        minHeight: toRem(48),
        padding: `0 ${toRem(16)}`,
        borderRadius: toRem(24),
        fontSize: toRem(15),
      },
    },
  },
]);
export const ButtonMain = style({
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  selectors: { '&:hover:not(:disabled)': { backgroundColor: color.Primary.MainHover } },
});
export const ButtonPlain = style({
  backgroundColor: 'transparent',
  color: color.Primary.Main,
  selectors: { '&:hover:not(:disabled)': { backgroundColor: color.Surface.ContainerHover } },
});
export const ButtonOnTint = style({
  backgroundColor: color.Surface.Container,
  selectors: { '&:hover:not(:disabled)': { backgroundColor: color.Surface.ContainerHover } },
});
export const ButtonSmall = style({
  minHeight: toRem(32),
  padding: `0 ${toRem(11)}`,
  fontSize: toRem(13),
});
/** In a sheet, where the phone's sizes are not around it. */
export const ButtonTouch = style({
  '@media': {
    '(pointer: coarse)': {
      minHeight: toRem(48),
      padding: `0 ${toRem(16)}`,
      borderRadius: toRem(24),
      fontSize: toRem(15),
    },
  },
});

export const IconButton = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: toRem(36),
    height: toRem(36),
    borderRadius: toRem(9),
    color: 'inherit',
    cursor: 'pointer',
    selectors: {
      '&:hover': { backgroundColor: color.Surface.ContainerHover },
      '&[aria-pressed="true"]': {
        backgroundColor: color.Primary.Container,
        color: color.Primary.OnContainer,
      },
      [phone]: { width: toRem(48), height: toRem(48), borderRadius: toRem(24) },
    },
  },
]);

/** A title over a part of the page, with an action at its end. */
export const Part = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  minHeight: toRem(32),
  margin: 0,
  color: muted,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: config.fontWeight.W600,
  selectors: { [phone]: { minHeight: toRem(48), fontSize: toRem(14) } },
});
/** What goes beside the name moves under it before either breaks. */
export const PartWraps = style({ flexWrap: 'wrap', rowGap: 0 });
export const PartName = style({ flexGrow: 1, minWidth: 0, margin: 0, font: 'inherit' });
export const PartLate = style({ color: color.Critical.Main });

export const Link = style([
  DefaultReset,
  FocusOutline,
  {
    minHeight: toRem(28),
    padding: `0 ${toRem(4)}`,
    borderRadius: toRem(6),
    color: color.Primary.Main,
    fontSize: toRem(13),
    lineHeight: toRem(18),
    fontWeight: config.fontWeight.W600,
    textAlign: 'end',
    cursor: 'pointer',
    selectors: {
      '&:hover': { textDecoration: 'underline' },
      [phone]: { minHeight: toRem(48), fontSize: toRem(14) },
    },
  },
]);

export const Nothing = style({
  margin: 0,
  padding: `${toRem(12)} 0 ${toRem(16)}`,
  maxWidth: '46ch',
  color: muted,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});
export const NothingTitle = style({
  display: 'block',
  color: color.Surface.OnContainer,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  fontWeight: config.fontWeight.W600,
});
export const Failed = style({
  margin: 0,
  padding: `${toRem(4)} 0 ${toRem(8)}`,
  color: color.Critical.Main,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

/* The page */

export const Fill = style({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  flexGrow: 1,
  minWidth: 0,
  minHeight: 0,
  height: '100%',
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  selectors: { [`&${Phone}`]: { backgroundColor: color.Background.Container } },
});
export const Scroll = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  selectors: { [phone]: { paddingBottom: 'var(--day-end, 0px)' } },
});
export const Header = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  flexShrink: 0,
  height: toRem(56),
  padding: `0 ${toRem(20)} 0 ${toRem(24)}`,
  borderBottom: line,
});
export const HeaderTitle = style({
  ...ellipsis,
  flexGrow: 1,
  margin: 0,
  fontSize: toRem(17),
  lineHeight: toRem(24),
  fontWeight: config.fontWeight.W600,
});

/* The desktop's list of views */

export const Views = style({ display: 'flex', flexDirection: 'column', gap: toRem(2) });
export const View = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(12),
    minHeight: toRem(36),
    padding: `0 ${toRem(10)}`,
    borderRadius: toRem(8),
    color: 'inherit',
    fontSize: toRem(14),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W500,
    textDecoration: 'none',
    cursor: 'pointer',
    '@media': {
      [MOTION_OK]: { transition: `background-color ${duration.Fast} ${easing.Standard}` },
    },
    selectors: {
      '&:hover': { backgroundColor: color.Background.ContainerHover },
      '&[aria-current="page"]': {
        backgroundColor: color.Primary.Container,
        color: color.Primary.OnContainer,
        fontWeight: config.fontWeight.W600,
      },
    },
  },
]);
export const ViewName = style({ ...ellipsis, flexGrow: 1, minWidth: 0 });
export const ViewCount = style({
  fontSize: toRem(13),
  fontWeight: config.fontWeight.W500,
  fontVariantNumeric: nums,
});

export const Mini = style({
  padding: `${toRem(20)} ${toRem(4)} ${toRem(16)}`,
  '@media': { '(max-height: 520px)': { display: 'none' } },
});
export const MiniHead = style({
  display: 'flex',
  alignItems: 'center',
  paddingInlineStart: toRem(6),
});
export const MiniName = style({
  flexGrow: 1,
  margin: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: config.fontWeight.W600,
});
export const MiniButton = style([
  IconButton,
  {
    width: toRem(28),
    height: toRem(28),
    selectors: { '&:hover': { backgroundColor: color.Background.ContainerHover } },
  },
]);
export const MiniGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  justifyItems: 'center',
  rowGap: toRem(1),
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontVariantNumeric: nums,
});
export const MiniWeekday = style({
  display: 'flex',
  alignItems: 'center',
  height: toRem(24),
  opacity: 0.72,
});
export const MiniDay = style([
  DefaultReset,
  FocusOutline,
  {
    position: 'relative',
    width: toRem(28),
    height: toRem(28),
    borderRadius: toRem(8),
    color: 'inherit',
    fontSize: 'inherit',
    textAlign: 'center',
    cursor: 'pointer',
    selectors: {
      '&:hover': { backgroundColor: color.Background.ContainerHover },
      '&[data-chosen="true"]': { boxShadow: `inset 0 0 0 ${toRem(1.5)} ${color.Primary.Main}` },
      '&[aria-current="date"]': {
        backgroundColor: color.Primary.Main,
        color: color.Primary.OnMain,
        fontWeight: config.fontWeight.W600,
      },
      '&[data-busy="true"]::after': {
        content: '""',
        position: 'absolute',
        left: `calc(50% - ${toRem(2)})`,
        bottom: toRem(2),
        width: toRem(4),
        height: toRem(4),
        borderRadius: '50%',
        backgroundColor: color.Primary.Main,
      },
      '&[aria-current="date"][data-busy="true"]::after': {
        backgroundColor: color.Primary.OnMain,
      },
    },
  },
]);
export const MiniOther = style({ opacity: 0.72 });

/* Today */

export const Today = style({
  display: 'grid',
  gridTemplateColumns: `minmax(0, 1fr) ${toRem(340)}`,
  gridTemplateRows: 'auto 1fr',
  minHeight: '100%',
  '@media': { [NARROW]: { display: 'block' } },
  selectors: { [phone]: { display: 'block', minHeight: 0 } },
});
const wash = (amount: number) => `color-mix(in srgb, ${washHue} ${amount}%, transparent)`;
export const Hello = style({
  gridColumn: '1 / -1',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-end',
  gap: `${toRem(12)} ${toRem(16)}`,
  padding: `${toRem(26)} ${toRem(32)} ${toRem(22)}`,
  backgroundImage: `linear-gradient(180deg, ${wash(15)}, ${wash(0)})`,
  selectors: { [phone]: { padding: `${toRem(14)} ${toRem(16)} ${toRem(6)}`, background: 'none' } },
});
export const HelloText = style({ flex: `1 1 ${toRem(280)}`, minWidth: 0 });
export const HelloTitle = style({
  margin: 0,
  fontSize: toRem(28),
  lineHeight: toRem(34),
  fontWeight: 650,
  letterSpacing: '-0.02em',
});
export const Summary = style({
  margin: `${toRem(6)} 0 0`,
  maxWidth: '64ch',
  color: muted,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  fontVariantNumeric: nums,
  selectors: { [phone]: { margin: 0 } },
});
export const HelloActions = style({ display: 'flex', flexWrap: 'wrap', gap: toRem(8) });

export const Line = style({
  padding: `${toRem(4)} ${toRem(24)} ${toRem(40)} ${toRem(32)}`,
  '@media': { [NARROW]: { maxWidth: toRem(760) } },
  selectors: { [phone]: { padding: `0 ${toRem(16)}` } },
});
export const Rows = style({ listStyle: 'none', margin: 0, padding: 0 });
export const Aside = style({
  padding: `${toRem(4)} ${toRem(24)} ${toRem(40)} ${toRem(20)}`,
  borderInlineStart: line,
  '@media': {
    [NARROW]: {
      maxWidth: toRem(760),
      border: 'none',
      padding: `0 ${toRem(24)} ${toRem(40)} ${toRem(32)}`,
    },
  },
  selectors: { [phone]: { border: 'none', padding: `${toRem(12)} ${toRem(16)} ${toRem(16)}` } },
});

export const Early = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(6),
    minHeight: toRem(36),
    borderRadius: toRem(8),
    color: muted,
    fontSize: toRem(13),
    lineHeight: toRem(18),
    fontWeight: config.fontWeight.W500,
    cursor: 'pointer',
    selectors: { [phone]: { minHeight: toRem(48), fontSize: toRem(14) } },
  },
]);
export const EarlyMark = style({
  display: 'flex',
  '@media': { [MOTION_OK]: { transition: `transform ${duration.Base} ${easing.Standard}` } },
  selectors: { '[aria-expanded="true"] > &': { transform: 'rotate(90deg)' } },
});

export const Now = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  padding: `${toRem(6)} 0`,
  color: color.Critical.Main,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: config.fontWeight.W600,
  fontVariantNumeric: nums,
  selectors: {
    '&::after': {
      content: '""',
      flexGrow: 1,
      height: toRem(2),
      borderRadius: toRem(1),
      backgroundColor: color.Critical.Main,
    },
  },
});

/** The time, the mark, the words, and what can be done. */
export const Item = style({
  position: 'relative',
  display: 'grid',
  gridTemplateColumns: `minmax(var(--day-time, ${toRem(52)}), auto) ${toRem(
    28
  )} minmax(0, 1fr) auto`,
  alignItems: 'start',
  padding: `${toRem(8)} 0`,
  selectors: { [phone]: { padding: `${toRem(10)} 0` } },
});
export const ItemTime = style({
  display: 'flex',
  flexDirection: 'column',
  minWidth: toRem(52),
  fontWeight: config.fontWeight.W600,
  fontSize: toRem(14),
  lineHeight: toRem(21),
  fontVariantNumeric: nums,
  whiteSpace: 'nowrap',
});
export const ItemEnd = style({
  color: muted,
  fontSize: toRem(12),
  lineHeight: toRem(18),
  fontWeight: config.fontWeight.W400,
});
export const ItemMark = style({
  display: 'flex',
  justifyContent: 'center',
  alignSelf: 'stretch',
  paddingTop: toRem(1),
  color: muted,
});
export const Bar = style({
  width: toRem(4),
  minHeight: toRem(38),
  borderRadius: toRem(2),
  backgroundColor: color.Primary.Main,
});
export const BarMaybe = style({
  backgroundColor: 'transparent',
  backgroundImage: `repeating-linear-gradient(${color.Primary.Main} 0 ${toRem(
    5
  )}, transparent ${toRem(5)} ${toRem(9)})`,
});
export const BarQuiet = style({ backgroundColor: fieldLine });
export const ItemTitle = style({
  margin: 0,
  fontSize: toRem(15),
  lineHeight: toRem(21),
  fontWeight: config.fontWeight.W600,
  overflowWrap: 'anywhere',
  display: '-webkit-box',
  WebkitLineClamp: 3,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  selectors: { [phone]: { fontSize: toRem(16), lineHeight: toRem(22) } },
});
export const ItemFacts = style({
  margin: 0,
  color: muted,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  overflowWrap: 'anywhere',
  selectors: { [phone]: { fontSize: toRem(14), lineHeight: toRem(20) } },
});
export const ItemMore = style({ margin: `${toRem(-6)} ${toRem(-4)} ${toRem(-6)} 0`, color: muted });
export const ItemOver = style({ opacity: 0.8 });
export const Dimmed = style({ color: muted, fontWeight: config.fontWeight.W500 });
export const Struck = style({ textDecoration: 'line-through' });

/** What comes next: the one thing on the page that is filled. */
export const Next = style({
  margin: `${toRem(8)} ${toRem(-12)}`,
  padding: toRem(14),
  paddingInlineStart: toRem(12),
  borderRadius: toRem(12),
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
  selectors: {
    [phone]: {
      margin: `${toRem(8)} ${toRem(-8)}`,
      padding: toRem(12),
      paddingInlineStart: toRem(8),
    },
  },
});
export const NextQuiet = style({ color: 'inherit' });
export const NextTitle = style({ fontSize: toRem(17), lineHeight: toRem(23) });
export const NextActions = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: toRem(8),
  marginTop: toRem(12),
});
export const Faces = style({ display: 'flex', marginInlineEnd: toRem(10) });
export const Face = style({
  display: 'flex',
  borderRadius: '50%',
  marginInlineEnd: toRem(-6),
  boxShadow: `0 0 0 ${toRem(2)} ${color.Primary.Container}`,
});

export const Free = style({
  display: 'grid',
  gridTemplateColumns: `minmax(calc(var(--day-time, ${toRem(52)}) + ${toRem(
    28
  )}), auto) minmax(0, 1fr) auto`,
  alignItems: 'center',
  minHeight: toRem(44),
  margin: `${toRem(2)} 0`,
  borderRadius: toRem(10),
  color: muted,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontVariantNumeric: nums,
  '@media': {
    [MOTION_OK]: { transition: `background-color ${duration.Fast} ${easing.Standard}` },
  },
  selectors: { [phone]: { minHeight: toRem(48), fontSize: toRem(14) } },
});
/** A task is held over it. */
export const FreeOver = style({
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
  boxShadow: `inset 0 0 0 ${toRem(1.5)} ${color.Primary.Main}`,
});
export const Whole = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  minHeight: toRem(32),
  margin: `${toRem(2)} 0`,
  padding: `${toRem(4)} ${toRem(12)}`,
  borderRadius: toRem(8),
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  overflowWrap: 'anywhere',
  selectors: { [phone]: { minHeight: toRem(48), backgroundColor: phoneRaised } },
});
export const Later = style({ marginTop: toRem(22) });
export const LaterText = style({ margin: 0, color: muted, fontVariantNumeric: nums });

/* A task */

const appear = keyframes({ from: { opacity: 0 } });
const leave = keyframes({ to: { opacity: 0.55 } });
export const Task = style({
  display: 'flex',
  alignItems: 'flex-start',
  gap: toRem(2),
  marginInlineStart: toRem(-8),
  borderRadius: toRem(10),
  '@media': {
    [MOTION_OK]: { transition: `background-color ${duration.Fast} ${easing.Standard}` },
  },
  selectors: {
    '&:hover': { backgroundColor: color.Surface.ContainerHover },
    '&[data-chosen="true"]': { backgroundColor: color.Primary.Container },
    '&[draggable="true"]': { cursor: 'grab' },
    [phone]: { marginInlineStart: toRem(-12) },
  },
});
export const TaskLeaving = style({
  '@media': { [MOTION_OK]: { animation: `${leave} ${duration.Slow} ${easing.Standard} forwards` } },
});
/** Said only when sending takes a while. */
export const Sending = style({
  '@media': {
    [MOTION_OK]: { animation: `${appear} ${duration.Base} ${easing.Standard} 1s backwards` },
  },
});
export const TaskText = style([
  DefaultReset,
  FocusOutline,
  {
    flexGrow: 1,
    minWidth: 0,
    padding: `${toRem(8)} ${toRem(8)} ${toRem(8)} 0`,
    borderRadius: toRem(6),
    color: 'inherit',
    textAlign: 'start',
    cursor: 'pointer',
    selectors: { [phone]: { padding: `${toRem(12)} ${toRem(4)} ${toRem(12)} 0` } },
  },
]);
export const TaskTitle = style({
  display: '-webkit-box',
  WebkitLineClamp: 3,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  overflowWrap: 'anywhere',
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontWeight: config.fontWeight.W500,
  selectors: { [phone]: { fontSize: toRem(16), lineHeight: toRem(22) } },
});
export const TaskFacts = style({
  display: 'block',
  color: muted,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  overflowWrap: 'anywhere',
  selectors: {
    [phone]: { fontSize: toRem(14), lineHeight: toRem(20) },
    [`[data-chosen="true"] &`]: { color: color.Primary.OnContainer },
  },
});
export const TaskLate = style({ color: color.Critical.Main });
export const Unsent = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: toRem(12),
  fontSize: toRem(14),
});

/* Tasks */

export const Two = style({ display: 'flex', flexGrow: 1, minHeight: 0 });
export const ListArea = style([
  Scroll,
  {
    minWidth: 0,
    padding: `${toRem(16)} ${toRem(24)} ${toRem(48)}`,
    selectors: {
      [phone]: { padding: `${toRem(14)} ${toRem(16)} var(--day-end, 0px)` },
    },
  },
]);
export const ListWidth = style({ maxWidth: toRem(760) });
export const Group = style({ marginTop: toRem(12) });

export const Quick = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  minHeight: toRem(46),
  padding: `0 ${toRem(6)} 0 ${toRem(12)}`,
  border: `${toRem(1)} solid ${fieldLine}`,
  borderRadius: toRem(11),
  color: muted,
  selectors: {
    '&:focus-within': {
      borderColor: color.Primary.Main,
      boxShadow: `inset 0 0 0 ${toRem(1)} ${color.Primary.Main}`,
    },
    [phone]: { minHeight: toRem(56), borderRadius: toRem(14) },
  },
});
/** In a sheet, where the phone's sizes are not around it. */
export const QuickTall = style({
  '@media': { '(pointer: coarse)': { minHeight: toRem(56), borderRadius: toRem(14) } },
});
export const QuickInput = style({
  flexGrow: 1,
  minWidth: 0,
  minHeight: toRem(44),
  alignSelf: 'stretch',
  padding: 0,
  border: 'none',
  outline: 'none',
  background: 'none',
  color: color.Surface.OnContainer,
  font: 'inherit',
  fontSize: toRem(15),
  selectors: {
    '&::placeholder': { color: muted, opacity: 1 },
    [phone]: { fontSize: toRem(16) },
  },
});
/** Leaves the whole line to the field while there is nothing to add. */
export const QuickButton = style({
  '@media': { '(pointer: coarse)': { selectors: { '&:disabled': { display: 'none' } } } },
});
export const Hint = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: toRem(6),
  minHeight: toRem(28),
  margin: 0,
  padding: `${toRem(6)} ${toRem(2)} 0`,
  color: muted,
  fontSize: toRem(13),
  lineHeight: toRem(18),
});
export const HintPart = style([
  FadeIn,
  {
    padding: `${toRem(1)} ${toRem(7)}`,
    borderRadius: toRem(6),
    backgroundColor: color.Primary.Container,
    color: color.Primary.OnContainer,
    fontWeight: config.fontWeight.W600,
  },
]);
/** The room chosen for a new task; a press takes it away. */
export const RoomChip = style([
  DefaultReset,
  FocusOutline,
  {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    gap: toRem(6),
    maxWidth: '100%',
    minHeight: toRem(32),
    padding: `0 ${toRem(8)} 0 ${toRem(12)}`,
    borderRadius: toRem(16),
    backgroundColor: color.Primary.Container,
    color: color.Primary.OnContainer,
    fontWeight: config.fontWeight.W600,
    cursor: 'pointer',
    // A finger's 48 dp around it.
    '::after': { content: '""', position: 'absolute', inset: toRem(-8) },
  },
]);

/** The rooms for a `#` in the quick add line. */
export const RoomList = style({
  maxHeight: `min(${toRem(240)}, calc((100dvh - var(--rimpo-inset-ime, 0px)) * 0.35))`,
  marginBottom: toRem(8),
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  color: color.Surface.OnContainer,
});
export const RoomListOver = style({
  position: 'fixed',
  zIndex: config.zIndex.Max,
  margin: 0,
  border: line,
  borderRadius: toRem(14),
  backgroundColor: color.Surface.Container,
  boxShadow: `0 ${toRem(8)} ${toRem(28)} ${color.Other.Shadow}`,
});
export const RoomOption = style([
  DefaultReset,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(12),
    minHeight: toRem(48),
    padding: `${toRem(4)} ${toRem(12)}`,
    cursor: 'pointer',
    selectors: {
      '&:hover': { backgroundColor: color.Surface.ContainerHover },
      '&[aria-selected="true"]': {
        backgroundColor: color.Primary.Container,
        color: color.Primary.OnContainer,
      },
    },
  },
]);

export const Panel = style([
  FadeIn,
  {
    flexShrink: 0,
    width: toRem(320),
    overflowY: 'auto',
    borderInlineStart: line,
    '@media': { [NARROW]: { width: toRem(290) } },
  },
]);
export const PanelHead = style({
  display: 'flex',
  alignItems: 'center',
  padding: `${toRem(10)} ${toRem(10)} 0 ${toRem(16)}`,
});
export const PanelTitle = style({
  margin: 0,
  padding: `${toRem(4)} ${toRem(16)} ${toRem(10)}`,
  fontSize: toRem(18),
  lineHeight: toRem(24),
  fontWeight: config.fontWeight.W600,
  overflowWrap: 'anywhere',
});
export const PanelSource = style({ padding: `${toRem(8)} ${toRem(16)} ${toRem(4)}` });
export const Quote = style({ display: 'flex', gap: toRem(10), marginTop: toRem(6) });
export const QuoteText = style({
  margin: `${toRem(2)} 0 0`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
  display: '-webkit-box',
  WebkitLineClamp: 6,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
});
export const PanelActions = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: toRem(8),
  padding: `${toRem(12)} ${toRem(16)} ${toRem(20)}`,
});

/* The phone's week over its day */

export const Week = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  flexShrink: 0,
  padding: `0 ${toRem(8)} ${toRem(6)}`,
});
export const WeekDay = style([
  DefaultReset,
  FocusOutline,
  {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: toRem(2),
    minHeight: toRem(60),
    borderRadius: toRem(12),
    color: muted,
    fontSize: toRem(12),
    lineHeight: toRem(16),
    cursor: 'pointer',
    selectors: {
      '&[data-busy="true"]::after': {
        content: '""',
        position: 'absolute',
        bottom: toRem(-2),
        width: toRem(4),
        height: toRem(4),
        borderRadius: '50%',
        backgroundColor: color.Primary.Main,
      },
    },
  },
]);
export const WeekNumber = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(34),
  height: toRem(34),
  borderRadius: '50%',
  color: color.Surface.OnContainer,
  fontSize: toRem(16),
  fontWeight: config.fontWeight.W600,
  fontVariantNumeric: nums,
  selectors: {
    '[aria-current="date"] > &': { color: color.Primary.Main },
    '[aria-pressed="true"] > &': {
      backgroundColor: color.Primary.Main,
      color: color.Primary.OnMain,
    },
  },
});

/* Forms in sheets and dialogs */

export const Form = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(12),
  padding: `${toRem(8)} ${toRem(16)} ${toRem(16)}`,
});
export const Pair = style({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: toRem(12),
});
export const Field = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(5),
  minWidth: 0,
});
export const Label = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: config.fontWeight.W500,
  color: muted,
});
export const Select = style([
  DefaultReset,
  {
    width: '100%',
    minWidth: 0,
    height: toRem(44),
    padding: `0 ${toRem(10)}`,
    border: `${toRem(1)} solid ${fieldLine}`,
    borderRadius: toRem(10),
    backgroundColor: color.Surface.Container,
    color: color.Surface.OnContainer,
    fontSize: toRem(15),
    fontVariantNumeric: nums,
    '@media': {
      '(pointer: coarse)': { height: toRem(56), borderRadius: toRem(14), fontSize: toRem(16) },
    },
    selectors: {
      '&:focus-visible': {
        outline: 'none',
        borderColor: color.Primary.Main,
        boxShadow: `inset 0 0 0 ${toRem(1)} ${color.Primary.Main}`,
      },
    },
  },
]);
export const SelectButton = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: toRem(8),
  textAlign: 'start',
  cursor: 'pointer',
});
/** Keeps a form's button in view while its fields scroll, as over the keyboard. */
export const FormEnd = style({
  position: 'sticky',
  bottom: 0,
  zIndex: 1,
  margin: `0 ${toRem(-16)} ${toRem(-16)}`,
  padding: `${toRem(8)} ${toRem(16)}`,
  backgroundColor: color.Surface.Container,
});
/** A form's only button. */
export const ButtonWide = style({
  width: '100%',
  minHeight: toRem(44),
  '@media': { '(pointer: coarse)': { minHeight: toRem(52), borderRadius: toRem(26) } },
});
export const FormNote = style({
  margin: 0,
  color: muted,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontVariantNumeric: nums,
});
export const Choice = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(12),
    width: '100%',
    minHeight: toRem(48),
    padding: `${toRem(6)} ${toRem(16)}`,
    color: 'inherit',
    textAlign: 'start',
    cursor: 'pointer',
    '@media': { '(pointer: coarse)': { minHeight: toRem(56) } },
    selectors: {
      '&:hover': { backgroundColor: color.Surface.ContainerHover },
      '&:disabled': { opacity: 0.6, cursor: 'default' },
    },
  },
]);
export const ChoiceCritical = style({ color: color.Critical.Main, borderTop: line });
export const ChoiceText = style({ display: 'flex', flexDirection: 'column', minWidth: 0 });
export const ChoiceName = style({
  fontSize: toRem(15),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
});
export const ChoiceNote = style({ color: muted, fontSize: toRem(13), lineHeight: toRem(18) });
export const Choices = style({
  overflowY: 'auto',
  maxHeight: `min(${toRem(400)}, 50vh)`,
  margin: `0 0 ${toRem(8)}`,
});

/* Said after something was done */

const toastIn = keyframes({ from: { opacity: 0, transform: `translateY(${toRem(12)})` } });
/** Over the end of the page. */
export const ToastPlace = style({
  position: 'absolute',
  left: toRem(16),
  right: toRem(16),
  bottom: toRem(24),
  zIndex: 5,
  display: 'flex',
  justifyContent: 'center',
  pointerEvents: 'none',
  selectors: { [phone]: { bottom: 'var(--day-toast, 1.5rem)' } },
});
/** At the end of what is seen of a sheet. */
export const ToastInSheet = style({
  position: 'sticky',
  bottom: toRem(8),
  zIndex: 2,
  display: 'flex',
  justifyContent: 'center',
  padding: `0 ${toRem(16)}`,
  pointerEvents: 'none',
});
export const Toast = style({
  pointerEvents: 'auto',
  display: 'flex',
  alignItems: 'center',
  gap: toRem(10),
  minHeight: toRem(44),
  padding: `${toRem(4)} ${toRem(6)} ${toRem(4)} ${toRem(16)}`,
  borderRadius: toRem(11),
  backgroundColor: '#203642',
  color: '#F4F8F6',
  fontSize: toRem(14),
  lineHeight: toRem(20),
  boxShadow: `0 ${toRem(8)} ${toRem(28)} ${color.Other.Shadow}`,
  '@media': { [MOTION_OK]: { animation: `${toastIn} ${duration.Base} ${easing.Enter}` } },
});
export const ToastText = style({
  padding: `${toRem(6)} ${toRem(10)} ${toRem(6)} 0`,
  overflowWrap: 'anywhere',
});
export const ToastUndo = style([
  DefaultReset,
  FocusOutline,
  {
    flexShrink: 0,
    minHeight: toRem(36),
    padding: `0 ${toRem(10)}`,
    borderRadius: toRem(8),
    color: '#8AD3B8',
    fontWeight: config.fontWeight.W600,
    cursor: 'pointer',
    selectors: { [phone]: { minHeight: toRem(48) } },
  },
]);

/* Saved messages */

export const Saved = style({
  display: 'flex',
  gap: toRem(12),
  margin: `0 ${toRem(-8)}`,
  padding: `${toRem(12)} ${toRem(8)}`,
  borderRadius: toRem(12),
  selectors: { '&:hover': { backgroundColor: color.Surface.ContainerHover } },
});
export const SavedBody = style({ flexGrow: 1, minWidth: 0 });
export const SavedHead = style({
  margin: 0,
  color: muted,
  fontSize: toRem(13),
  lineHeight: toRem(20),
});
export const SavedSender = style({
  color: color.Surface.OnContainer,
  fontSize: toRem(14),
  fontWeight: config.fontWeight.W600,
});
export const SavedText = style({
  margin: `${toRem(2)} 0 ${toRem(4)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
  display: '-webkit-box',
  WebkitLineClamp: 6,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  selectors: { [phone]: { fontSize: toRem(16), lineHeight: toRem(23) } },
});
export const SavedActions = style({
  display: 'flex',
  flexWrap: 'wrap',
  marginInlineStart: toRem(-11),
  selectors: { [phone]: { marginInlineStart: toRem(-16) } },
});
/** Left with what is above, also in two lines. */
export const SavedAction = style({ selectors: { '&&': { textAlign: 'start' } } });
export const NoteMini = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'block',
    width: `calc(100% + ${toRem(16)})`,
    margin: `0 ${toRem(-8)}`,
    padding: toRem(8),
    borderRadius: toRem(10),
    color: 'inherit',
    textAlign: 'start',
    textDecoration: 'none',
    cursor: 'pointer',
    selectors: {
      '&:hover': { backgroundColor: color.Surface.ContainerHover },
      [phone]: { padding: `${toRem(10)} ${toRem(8)}` },
    },
  },
]);
/** A button that is a link: the browser has to see one to open a page. */
export const ButtonLink = style({ textDecoration: 'none' });
/** Words over a sheet's rows, on the same edge. */
export const LayerNote = style({ padding: `0 ${toRem(16)} ${toRem(8)}` });
export const AgendaArea = style({ flexGrow: 1, minHeight: 0 });

/* The phone's row of views */

export const Tabs = style({
  display: 'flex',
  flexShrink: 0,
  gap: toRem(2),
  padding: `0 ${toRem(6)}`,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  borderBottom: `${toRem(1)} solid color-mix(in srgb, ${color.Background.OnContainer} 10%, ${
    color.Background.Container
  })`,
  selectors: { '&::-webkit-scrollbar': { display: 'none' } },
});
export const Tab = style([
  DefaultReset,
  FocusOutline,
  {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flex: '1 0 auto',
    minHeight: toRem(48),
    padding: `0 ${toRem(10)}`,
    color: muted,
    fontSize: toRem(14),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W600,
    whiteSpace: 'nowrap',
    textDecoration: 'none',
    selectors: {
      '&[aria-current="page"]': { color: color.Primary.Main },
      '&[aria-current="page"]::after': {
        content: '""',
        position: 'absolute',
        left: toRem(10),
        right: toRem(10),
        bottom: 0,
        height: toRem(3),
        borderRadius: `${toRem(3)} ${toRem(3)} 0 0`,
        backgroundColor: color.Primary.Main,
      },
    },
  },
]);
