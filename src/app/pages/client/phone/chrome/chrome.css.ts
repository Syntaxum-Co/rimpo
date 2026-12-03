import { globalStyle, keyframes, style, styleVariants } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { rimpoSidebar } from '../../../../../colors.css';

// Motion: ~250 ms with the standard easing; reduced motion drops slides and ripples.
const DURATION = '250ms';
const EASING = 'cubic-bezier(0.2, 0, 0, 1)';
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
  animation: `${rippleFade} 250ms linear forwards`,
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

/* Top app bar */

export const topAppBar = style({
  flexShrink: 0,
  position: 'relative',
  zIndex: 1,
  paddingTop: 'var(--phone-top)',
  backgroundColor: rimpoSidebar,
  color: color.Background.OnContainer,
  transition: `box-shadow ${DURATION} ${EASING}`,
});

export const topAppBarElevated = style({
  boxShadow: `0 ${toRem(1)} ${toRem(3)} ${color.Other.Shadow}`,
});

export const topAppBarRow = style({
  display: 'flex',
  alignItems: 'center',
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

export const topAppBarTitle = style({
  ...ellipsis,
  margin: 0,
  fontSize: toRem(18),
  lineHeight: toRem(24),
  fontWeight: 500,
});

export const topAppBarSubtitle = style({
  ...ellipsis,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  opacity: 0.72,
});

export const topAppBarSlot = style({
  display: 'flex',
  alignItems: 'center',
  flexShrink: 0,
  selectors: { '&:first-child': { paddingLeft: toRem(12) } },
});

/* Bottom navigation */

export const bottomNav = style({
  flexShrink: 0,
  display: 'flex',
  height: `calc(${toRem(64)} + var(--phone-bottom))`,
  paddingBottom: 'var(--phone-bottom)',
  backgroundColor: color.Background.Container,
  color: color.Background.OnContainer,
  borderTop: `${toRem(1)} solid ${color.Background.ContainerLine}`,
});

export const bottomNavItem = style({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: toRem(4),
  color: 'inherit',
  textDecoration: 'none',
  cursor: 'default',
  selectors: { '&:focus-visible': focusRing },
});

export const bottomNavIcon = style({
  position: 'relative',
  width: toRem(64),
  height: toRem(32),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
});

export const bottomNavPill = style({
  position: 'absolute',
  inset: 0,
  borderRadius: toRem(16),
  transition: `background-color ${DURATION} ${EASING}`,
});

export const bottomNavPillActive = style({
  backgroundColor: color.Primary.Container,
});

export const bottomNavGlyph = style({
  position: 'relative',
  selectors: {
    [`${bottomNavItem}[aria-current="page"] &`]: { color: color.Primary.OnContainer },
  },
});

export const bottomNavBadge = style({
  position: 'absolute',
  top: toRem(2),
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
  fontSize: toRem(11),
  lineHeight: 1,
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
});

export const bottomNavLabel = style({
  ...ellipsis,
  maxWidth: '100%',
  fontSize: toRem(12),
  lineHeight: toRem(16),
  fontWeight: 500,
  selectors: {
    [`${bottomNavItem}[aria-current="page"] &`]: { fontWeight: 600 },
  },
});

/* Floating action button */

export const fab = style({
  position: 'absolute',
  right: toRem(16),
  bottom: toRem(16),
  zIndex: 1,
  width: toRem(56),
  height: toRem(56),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0,
  border: 'none',
  borderRadius: toRem(16),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  boxShadow: `0 ${toRem(2)} ${toRem(6)} ${color.Other.Shadow}`,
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
  paddingBottom: 'var(--phone-bottom)',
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
  padding: `0 ${toRem(24)} ${toRem(12)}`,
  fontSize: toRem(16),
  lineHeight: toRem(24),
  fontWeight: 500,
});

export const sheetBody = style({
  flexGrow: 1,
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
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
  padding: `0 ${toRem(16)}`,
  borderRadius: toRem(8),
  fontSize: toRem(14),
  fontWeight: 500,
  selectors: { '&:focus-visible': focusRing },
});

/* List row */

export const listRow = style({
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
export const listRowContent = style({
  flexGrow: 1,
  minWidth: 0,
  alignSelf: 'stretch',
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  paddingRight: toRem(16),
  borderBottom: `${toRem(1)} solid ${color.Surface.ContainerLine}`,
  selectors: { [`${listRow}:last-child &`]: { borderBottomColor: 'transparent' } },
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
  opacity: 0.72,
});

export const listRowTrailing = style({
  display: 'flex',
  alignItems: 'center',
  flexShrink: 0,
});

/* Screen transitions */

const slideInFromRight = keyframes({
  from: { transform: 'translateX(100%)' },
  to: { transform: 'translateX(0)' },
});

const slideInFromLeft = keyframes({
  from: { transform: 'translateX(-25%)', opacity: 0.6 },
  to: { transform: 'translateX(0)', opacity: 1 },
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

export const phoneScreenPage = style({
  flexGrow: 1,
  minHeight: 0,
  display: 'flex',
  flexDirection: 'column',
  animationDuration: DURATION,
  animationTimingFunction: EASING,
  animationFillMode: 'both',
});

const motion = (name: string) => ({
  animationName: name,
  '@media': { [REDUCED_MOTION]: { animationName: 'none' } },
});

export const phoneScreenMotion = styleVariants({
  push: motion(slideInFromRight),
  pop: motion(slideInFromLeft),
  fade: motion(fadeIn),
});
