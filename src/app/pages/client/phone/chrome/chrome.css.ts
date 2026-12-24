import { globalStyle, keyframes, style, styleVariants } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { rimpoAccent } from '../../../../../colors.css';
import { MOTION_OK, duration, easing } from '../../../../styles/Motion.css';
import {
  phoneHeaderTop,
  phoneMuted,
  phoneNavBg,
  phoneRaised,
  phoneSelectedBg,
  phoneSelectedOn,
} from '../../../../styles/phoneTokens.css';

// Panels and screens move at one pace; reduced motion drops slides and ripples.
const DURATION = duration.Slow;
const EASING = easing.Standard;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

const ellipsis = {
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
} as const;

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(-2),
} as const;

// The phone tokens live in a neutral module, so shared feature styles can use them too.
export * from '../../../../styles/phoneTokens.css';

/* Ripple */

const rippleGrow = keyframes({
  '0%': { transform: 'scale(0)', opacity: 0.12 },
  '62%': { transform: 'scale(1)', opacity: 0.12 },
  '100%': { transform: 'scale(1)', opacity: 0 },
});

const rippleFade = keyframes({
  '0%': { opacity: 0.12 },
  '100%': { opacity: 0 },
});

/** Every element that hosts a ripple. */
export const rippleHost = style({
  position: 'relative',
  overflow: 'hidden',
  isolation: 'isolate',
});

export const ripple = style({
  position: 'absolute',
  borderRadius: '50%',
  backgroundColor: 'currentColor',
  pointerEvents: 'none',
  opacity: 0,
  animation: `${rippleGrow} 400ms ${EASING} forwards`,
});

/** Reduced motion: a flat highlight over the whole surface instead of a growing circle. */
export const rippleFlat = style({
  position: 'absolute',
  inset: 0,
  backgroundColor: 'currentColor',
  pointerEvents: 'none',
  opacity: 0,
  animation: `${rippleFade} ${duration.Slow} linear forwards`,
});

/* Shared icon button (48 dp target, 24 dp icon) */

export const iconButton = style({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  width: toRem(48),
  height: toRem(48),
  padding: 0,
  border: 'none',
  borderRadius: '50%',
  background: 'none',
  color: 'inherit',
  cursor: 'default',
  selectors: { '&:focus-visible': focusRing },
});

/* Top app bar (pushed screens): Material 3's small top app bar. No divider: the bar takes a
   raised tone while content scrolls under it. */

export const topAppBar = style({
  flexShrink: 0,
  position: 'relative',
  zIndex: 1,
  paddingTop: 'var(--phone-top)',
  backgroundColor: 'inherit',
  color: 'inherit',
  transition: `background-color ${DURATION} ${EASING}`,
});

export const topAppBarElevated = style({
  backgroundColor: phoneRaised,
});

export const topAppBarRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(2),
  height: toRem(64),
  padding: `0 ${toRem(4)}`,
});

export const topAppBarHeading = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  padding: `0 ${toRem(8)}`,
  selectors: { '&:first-child': { paddingLeft: toRem(12) } },
});

/** Makes the whole title and subtitle one tap target (e.g. Agents' space switcher). */
export const topAppBarHeadingTappable = style({ position: 'relative' });

export const topAppBarHeadingHit = style({
  position: 'absolute',
  // 48 dp tall whatever the height of the text it covers.
  top: '50%',
  left: 0,
  right: 0,
  height: toRem(48),
  transform: 'translateY(-50%)',
  zIndex: 1,
  padding: 0,
  border: 'none',
  borderRadius: toRem(12),
  background: 'none',
  color: 'inherit',
  cursor: 'default',
  selectors: { '&:focus-visible': focusRing },
});

export const topAppBarSubtitleChevron = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: toRem(2),
  maxWidth: '100%',
});

// Material 3 Title Large (22/28, regular); with a subtitle under it, one step down.
export const topAppBarTitle = style({
  ...ellipsis,
  margin: 0,
  fontSize: toRem(22),
  lineHeight: toRem(28),
  fontWeight: 400,
  letterSpacing: 0,
});

export const topAppBarTitleCompact = style({
  fontSize: toRem(18),
  lineHeight: toRem(24),
  fontWeight: 500,
});

export const topAppBarSubtitle = style({
  ...ellipsis,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  color: phoneMuted,
});

/** A control in the title's place, filling the bar between back and the actions. */
export const topAppBarField = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  alignItems: 'center',
});

/** Read by assistive technology, not shown. */
export const visuallyHidden = style({
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
});

export const topAppBarSlot = style({
  display: 'flex',
  alignItems: 'center',
  flexShrink: 0,
  selectors: { '&:first-child': { paddingLeft: toRem(12) } },
});

/* Large header (tab roots): 26 sp title, workspace under it, search pill */

export const largeHeader = style({
  flexShrink: 0,
  position: 'relative',
  zIndex: 1,
  padding: `calc(var(--phone-top) + ${toRem(6)}) ${toRem(16)} ${toRem(10)}`,
  backgroundColor: color.Background.Container,
  // The status bar takes the top color (PhoneShell).
  backgroundImage: `linear-gradient(180deg, ${phoneHeaderTop} 0%, ${color.Background.Container} 100%)`,
  color: color.Background.OnContainer,
});

export const largeHeaderTop = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  height: toRem(56),
});

/** Leading mark and title; one tap target when the subtitle has an action. */
export const largeHeaderMain = style({
  position: 'relative',
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  alignSelf: 'stretch',
});

export const largeHeaderHit = style({
  position: 'absolute',
  inset: `${toRem(4)} ${toRem(-8)}`,
  zIndex: 1,
  padding: 0,
  border: 'none',
  borderRadius: toRem(14),
  background: 'none',
  color: 'inherit',
  cursor: 'default',
  selectors: { '&:focus-visible': focusRing },
});

export const largeHeaderText = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
});

export const largeHeaderTitle = style({
  ...ellipsis,
  margin: 0,
  // Large text makes everything larger; a title that is large already keeps its last letters.
  fontSize: `min(${toRem(26)}, 7.25vw)`,
  lineHeight: toRem(32),
  fontWeight: 650,
  letterSpacing: '-0.02em',
});

export const largeHeaderTitleRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(4),
  minWidth: 0,
});

export const largeHeaderTitleChevron = style({
  flexShrink: 0,
  opacity: 0.65,
});

export const largeHeaderSubtitle = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(2),
  minWidth: 0,
  marginTop: toRem(-2),
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 500,
  opacity: 0.65,
});

export const largeHeaderSubtitleText = style({
  ...ellipsis,
  minWidth: 0,
});

/** The connection in the subtitle's place: a small spinner and muted text. */
export const headerStatus = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(6),
  minWidth: 0,
});

export const largeHeaderSlot = style({
  display: 'flex',
  alignItems: 'center',
  flexShrink: 0,
});

/* Search pill */

export const searchPill = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(10),
  width: '100%',
  height: toRem(48),
  marginTop: toRem(6),
  padding: `0 ${toRem(16)}`,
  border: 'none',
  borderRadius: toRem(23),
  backgroundColor: phoneRaised,
  color: phoneMuted,
  font: 'inherit',
  fontSize: toRem(15),
  lineHeight: toRem(20),
  textAlign: 'start',
  cursor: 'default',
  selectors: { '&:focus-visible': focusRing },
});

export const searchPillText = style({
  ...ellipsis,
  minWidth: 0,
});

/* The keyboard: the page keeps its height, and the activity says how much is covered. */

/** Ends a screen with fields over the keyboard. */
export const KEYBOARD_SPACE = 'var(--rimpo-inset-ime, 0px)';
/** What is left of the bottom inset inside such a screen: the keyboard's includes it. */
export const BOTTOM_OVER_KEYBOARD = `max(0px, var(--phone-bottom, 0px) - ${KEYBOARD_SPACE})`;

/* Bottom navigation: a floating pill with the FAB beside it */

export const navDock = style({
  position: 'absolute',
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 2,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: toRem(12),
  padding: `${toRem(28)} ${toRem(14)} calc(${toRem(14)} + var(--phone-bottom))`,
  // Taps beside the bar and the FAB go through to the rows.
  pointerEvents: 'none',
});

/** Room the dock takes over the end of a scrolled list, so the last row clears the bar. */
export const NAV_DOCK_SPACE = `calc(${toRem(64 + 28 + 14 + 12)} + var(--phone-bottom))`;

/** The scrolling list of a tab root (Rooms, Agents, Activity): it ends clear of the dock. */
export const phoneTabRootList = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'none',
  paddingBottom: NAV_DOCK_SPACE,
});

export const bottomNav = style({
  pointerEvents: 'auto',
  display: 'flex',
  gap: toRem(4),
  // With the FAB beside it, it fits a 360 dp screen.
  width: `min(${toRem(328)}, calc(100vw - ${toRem(96)}))`,
  boxSizing: 'border-box',
  height: toRem(64),
  padding: toRem(6),
  borderRadius: toRem(32),
  backgroundColor: phoneNavBg,
  color: phoneMuted,
  boxShadow: `0 ${toRem(8)} ${toRem(24)} ${color.Other.Shadow}, inset 0 0 0 ${toRem(
    1
  )} color-mix(in srgb, ${color.Background.OnContainer} 6%, transparent)`,
});

export const bottomNavItem = style({
  position: 'relative',
  // The bar's width is shared by need, so a long word has room beside a short one.
  flex: '1 1 auto',
  minWidth: 48,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: toRem(2),
  borderRadius: toRem(26),
  color: 'inherit',
  textDecoration: 'none',
  cursor: 'default',
  transition: `background-color ${duration.Base} ${EASING}, color ${duration.Base} ${EASING}`,
  selectors: {
    '&:focus-visible': focusRing,
    '&[aria-current="page"]': {
      backgroundColor: phoneSelectedBg,
      color: phoneSelectedOn,
    },
  },
});

export const bottomNavRipple = style({
  position: 'absolute',
  inset: 0,
  borderRadius: 'inherit',
  pointerEvents: 'none',
});

export const bottomNavIcon = style({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
});

/*
 * Tab icons answer being chosen, once: touch has no hover. Each moves as what it shows would:
 * the bubble pops, the person lifts, the bell rings (also once when something new needs you).
 */
const iconPop = keyframes({ '40%': { transform: 'scale(1.16)' } });
const iconLift = keyframes({ '40%': { transform: `translateY(${toRem(-3)})` } });
const iconRing = keyframes({
  '25%': { transform: 'rotate(12deg)' },
  '55%': { transform: 'rotate(-9deg)' },
  '80%': { transform: 'rotate(4deg)' },
});
export const bottomNavGesture = styleVariants({
  pop: {},
  lift: {},
  ring: {},
});
const gesture = (className: string, name: string, time: string) =>
  globalStyle(`${className} svg`, {
    transformOrigin: name === iconRing ? '50% 10%' : undefined,
    '@media': { [MOTION_OK]: { animation: `${name} ${time} ${easing.Standard}` } },
  });
gesture(bottomNavGesture.pop, iconPop, duration.Slow);
gesture(bottomNavGesture.lift, iconLift, duration.Slow);
gesture(bottomNavGesture.ring, iconRing, '450ms');

const badgePop = keyframes({ from: { opacity: 0, transform: 'scale(0.6)' } });
const poppingIn = {
  [MOTION_OK]: { animation: `${badgePop} ${duration.Base} ${easing.Soft} backwards` },
};

export const bottomNavBadge = style({
  '@media': poppingIn,
  position: 'absolute',
  top: toRem(-5),
  left: `calc(50% + ${toRem(6)})`,
  minWidth: toRem(16),
  height: toRem(16),
  padding: `0 ${toRem(4)}`,
  borderRadius: toRem(8),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  fontSize: toRem(10.5),
  lineHeight: 1,
  fontWeight: 700,
  fontVariantNumeric: 'tabular-nums',
  selectors: {
    '&[data-mention=true]': { backgroundColor: rimpoAccent.Main, color: rimpoAccent.OnMain },
  },
});

/** Coral: something new on the tab needs attention (mentions, invites). */
export const bottomNavDot = style({
  '@media': poppingIn,
  position: 'absolute',
  top: toRem(7),
  left: `calc(50% + ${toRem(6)})`,
  width: toRem(8),
  height: toRem(8),
  borderRadius: toRem(4),
  backgroundColor: rimpoAccent.Main,
});

export const bottomNavLabel = style({
  ...ellipsis,
  maxWidth: '100%',
  // Large text makes the bar no wider, so its words grow only as far as they fit.
  fontSize: `min(${toRem(11)}, max(11px, 3.06vw))`,
  lineHeight: toRem(14),
  fontWeight: 600,
});

/* Floating action button, beside the bottom bar */

export const fab = style({
  pointerEvents: 'auto',
  flexShrink: 0,
  width: toRem(64),
  height: toRem(64),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0,
  border: 'none',
  borderRadius: toRem(22),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  boxShadow: `0 ${toRem(8)} ${toRem(24)} ${color.Other.Shadow}`,
  cursor: 'default',
  selectors: {
    '&:focus-visible': {
      outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(2),
    },
  },
});

/* Bottom sheet */

export const sheetRoot = style({
  position: 'fixed',
  inset: 0,
  zIndex: config.zIndex.Z400,
});

export const sheetScrim = style({
  position: 'absolute',
  inset: 0,
  backgroundColor: color.Other.Overlay,
  opacity: 0,
  transition: `opacity ${DURATION} ${EASING}`,
  '@media': { [REDUCED_MOTION]: { transition: 'none' } },
});

export const sheetPanel = style({
  position: 'absolute',
  left: 0,
  right: 0,
  bottom: 0,
  display: 'flex',
  flexDirection: 'column',
  maxHeight: `calc(100% - var(--phone-top, 0px) - ${toRem(48)})`,
  // The keyboard covers the page instead of making it shorter.
  paddingBottom: 'max(var(--rimpo-inset-ime, 0px), var(--phone-bottom))',
  borderRadius: `${toRem(28)} ${toRem(28)} 0 0`,
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  transform: 'translateY(100%)',
  transition: `transform ${DURATION} ${EASING}`,
  outline: 'none',
  '@media': { [REDUCED_MOTION]: { transition: 'none' } },
});

export const sheetShown = style({});

globalStyle(`${sheetShown} ${sheetScrim}`, { opacity: 1 });
globalStyle(`${sheetShown} ${sheetPanel}`, { transform: 'translateY(0)' });

export const sheetDragZone = style({
  flexShrink: 0,
  touchAction: 'none',
});

export const sheetHandle = style({
  display: 'flex',
  justifyContent: 'center',
  padding: `${toRem(16)} 0`,
  selectors: {
    '&::before': {
      content: '""',
      width: toRem(32),
      height: toRem(4),
      borderRadius: toRem(2),
      backgroundColor: color.Surface.OnContainer,
      opacity: 0.4,
    },
  },
});

export const sheetTitle = style({
  ...ellipsis,
  margin: 0,
  // On the same edge as the rows below it.
  padding: `0 ${toRem(16)} ${toRem(12)}`,
  fontSize: toRem(17),
  lineHeight: toRem(24),
  fontWeight: 650,
  letterSpacing: '-0.01em',
});

export const sheetBody = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'none',
  paddingBottom: toRem(8),
});

/** Text actions at the end of a sheet (Cancel, Leave, Skip): 48 dp touch targets. */
export const sheetActionButton = style({
  border: 'none',
  background: 'none',
  color: color.Primary.Main,
  font: 'inherit',
  cursor: 'default',
  minHeight: toRem(48),
  minWidth: toRem(64),
  padding: `0 ${toRem(18)}`,
  borderRadius: toRem(24),
  fontSize: toRem(14.5),
  fontWeight: 600,
  selectors: { '&:focus-visible': focusRing },
});

/* Avatars */

export const avatarShape = styleVariants({
  circle: { borderRadius: '50%' },
  // 14 dp on 48 dp list avatars, 11 dp on 36-38 dp ones.
  square: { borderRadius: '29%' },
});

/* List row */

export const listRow = style({
  // Rows without a tap are plain blocks, which would add the padding to the full width.
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
  gap: toRem(16),
  width: '100%',
  padding: `0 0 0 ${toRem(16)}`,
  border: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  textAlign: 'left',
  cursor: 'default',
  selectors: { '&:focus-visible': focusRing },
});

/** An action that removes or leaves something: red, and set apart from the rows above it. */
export const listRowCritical = style({
  color: color.Critical.Main,
  selectors: {
    '*:not(&) + &': {
      marginTop: toRem(8),
      borderTop: `${toRem(1)} solid ${color.Surface.ContainerLine}`,
    },
  },
});

export const listRowHeight = styleVariants({
  56: { minHeight: toRem(56) },
  72: { minHeight: toRem(72) },
});

export const listRowLeading = style({
  display: 'flex',
  alignItems: 'center',
  flexShrink: 0,
});

// The divider sits under the text column, not under the avatar, and not after the last row.
// Actions in a sheet have none: space separates them (docs/design/ux-guide.md, Lines).
export const listRowContent = style({
  flexGrow: 1,
  minWidth: 0,
  alignSelf: 'stretch',
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  paddingRight: toRem(16),
  borderBottom: `${toRem(1)} solid ${color.Surface.ContainerLine}`,
  selectors: {
    [`${listRow}:last-child &`]: { borderBottomColor: 'transparent' },
    [`${sheetBody} &`]: { borderBottomColor: 'transparent' },
  },
});

export const listRowText = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  padding: `${toRem(8)} 0`,
});

export const listRowTitle = style({
  ...ellipsis,
  fontSize: toRem(16),
  lineHeight: toRem(24),
  fontWeight: 500,
});

export const listRowSubtitle = style({
  ...ellipsis,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const listRowTrailing = style({
  display: 'flex',
  alignItems: 'center',
  flexShrink: 0,
});

/* Screen transitions */

// A pushed screen slides in from the right while the one under it shifts 30% left (parallax).
// Back does the reverse: the leaving screen slides off to the right over the one returning.
const PARALLAX = '-30%';

const slideInFromRight = keyframes({
  from: { transform: 'translateX(100%)' },
  to: { transform: 'translateX(0)' },
});

const slideInFromParallax = keyframes({
  from: { transform: `translateX(${PARALLAX})` },
  to: { transform: 'translateX(0)' },
});

const slideOutToParallax = keyframes({
  from: { transform: 'translateX(0)' },
  to: { transform: `translateX(${PARALLAX})` },
});

const slideOutToRight = keyframes({
  from: { transform: 'translateX(0)' },
  to: { transform: 'translateX(100%)' },
});

const fadeIn = keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 },
});

export const phoneScreenFrame = style({
  position: 'relative',
  flexGrow: 1,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
});

/** Tab roots sit on the content background, which the system navigation bar matches. */
export const phoneScreenFrameRoot = style({
  backgroundColor: color.Background.Container,
  color: color.Background.OnContainer,
});

export const phoneScreenPage = style({
  flexGrow: 1,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  // Opaque, so a screen sliding over the previous one hides it.
  backgroundColor: 'inherit',
  animationDuration: DURATION,
  animationTimingFunction: EASING,
  animationFillMode: 'both',
});

const motion = (name: string) => ({
  animationName: name,
  '@media': { [REDUCED_MOTION]: { animationName: 'none' } },
});

export const phoneScreenMotion = styleVariants({
  push: [motion(slideInFromRight), { boxShadow: `0 0 ${toRem(24)} ${color.Other.Shadow}` }],
  pop: motion(slideInFromParallax),
  fade: motion(fadeIn),
});

/** A static copy of the screen being left, animated under (push) or over (pop) the new one. */
export const phoneScreenGhost = style({
  position: 'absolute',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
  pointerEvents: 'none',
  backgroundColor: 'inherit',
  animationDuration: DURATION,
  animationTimingFunction: EASING,
  animationFillMode: 'both',
});

export const phoneScreenGhostMotion = styleVariants({
  push: motion(slideOutToParallax),
  pop: motion(slideOutToRight),
});

/* Row lists with a trailing action: a list row and a button beside it (lobby, pinned). */

export const actionList = style({
  listStyle: 'none',
  margin: 0,
  padding: 0,
});

export const actionListItem = style({
  display: 'flex',
  alignItems: 'center',
  paddingRight: toRem(12),
});

export const actionListRow = style({
  flexGrow: 1,
  minWidth: 0,
});

/** On an app bar icon: what it opens needs you. */
export const actionDot = style({
  position: 'absolute',
  top: toRem(11),
  right: toRem(11),
  width: toRem(8),
  height: toRem(8),
  borderRadius: '50%',
  backgroundColor: rimpoAccent.Main,
});
