import { keyframes, style, styleVariants } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { duration, easing } from '../../../../styles/Motion.css';
import { rimpoSidebar } from '../../../../../colors.css';

const resetButton = {
  border: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  padding: 0,
  cursor: 'default',
} as const;

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(2),
} as const;

const onPetrol = '#F2F6F7';
const onPetrolMuted = 'rgba(242, 246, 247, 0.72)';
const leaveRed = '#D93F3F';

/* Faces: people of a call as overlapping circles */

export const faces = style({ display: 'flex', alignItems: 'center', flexShrink: 0 });

export const face = style({
  borderRadius: '50%',
  position: 'relative',
  overflow: 'hidden',
  flexShrink: 0,
  boxShadow: `0 0 0 ${toRem(2)} var(--call-face-ring, ${color.Surface.Container})`,
  selectors: { '& + &': { marginLeft: toRem(-8) } },
});

export const faceInitials = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  height: '100%',
  fontWeight: 600,
  lineHeight: 1,
  color: '#fff',
});

export const faceMore = style({
  marginLeft: toRem(6),
  fontSize: toRem(13),
  fontWeight: 600,
});

/* Banner in the room while a call runs there */

export const banner = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  minHeight: toRem(56),
  padding: `${toRem(8)} ${toRem(16)}`,
  backgroundColor: `color-mix(in srgb, ${color.Primary.Main} 14%, ${color.Surface.Container})`,
  borderBottom: `${toRem(1)} solid color-mix(in srgb, ${color.Primary.Main} 24%, transparent)`,
  vars: {
    '--call-face-ring': `color-mix(in srgb, ${color.Primary.Main} 14%, ${color.Surface.Container})`,
  },
});

export const bannerText = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  fontSize: toRem(14),
  lineHeight: toRem(18),
});

export const bannerTitle = style({ fontWeight: 600 });
export const bannerSub = style({ opacity: 0.72, fontSize: toRem(13) });

export const pillButton = style({
  ...resetButton,
  flexShrink: 0,
  height: toRem(36),
  padding: `0 ${toRem(18)}`,
  borderRadius: toRem(18),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  fontWeight: 600,
  fontSize: toRem(14),
  display: 'inline-flex',
  alignItems: 'center',
  gap: toRem(6),
  selectors: { '&:focus-visible': focusRing, '&:disabled': { opacity: 0.5 } },
});

/* Full-screen call */

export const callScreen = style({
  position: 'fixed',
  inset: 0,
  zIndex: 350,
  display: 'flex',
  flexDirection: 'column',
  backgroundColor: rimpoSidebar,
  color: onPetrol,
  paddingTop: 'var(--phone-top, 0px)',
  paddingBottom: 'var(--phone-bottom, 0px)',
  vars: { '--call-face-ring': rimpoSidebar },
});

export const callHeader = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  minHeight: toRem(64),
  padding: `0 ${toRem(8)}`,
});

export const roundIcon = style({
  ...resetButton,
  width: toRem(48),
  height: toRem(48),
  borderRadius: '50%',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  selectors: { '&:focus-visible': focusRing },
});

export const callTitle = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
});

export const callName = style({
  fontSize: toRem(18),
  fontWeight: 600,
  lineHeight: toRem(24),
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const callSub = style({
  fontSize: toRem(13),
  color: onPetrolMuted,
  fontVariantNumeric: 'tabular-nums',
});

export const stage = style({
  flexGrow: 1,
  minHeight: 0,
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  overflowY: 'auto',
});

export const videoStage = style({
  position: 'absolute',
  inset: `0 ${toRem(8)}`,
  borderRadius: toRem(20),
  overflow: 'hidden',
});

export const people = style({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  alignContent: 'center',
  gap: `${toRem(28)} ${toRem(24)}`,
  padding: toRem(24),
  maxWidth: toRem(420),
});

export const person = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(10),
  width: toRem(104),
});

const pulse = keyframes({
  '0%': { boxShadow: `0 0 0 ${toRem(3)} ${color.Primary.Main}` },
  '50%': {
    boxShadow: `0 0 0 ${toRem(7)} color-mix(in srgb, ${color.Primary.Main} 45%, transparent)`,
  },
  '100%': { boxShadow: `0 0 0 ${toRem(3)} ${color.Primary.Main}` },
});

export const personFace = style({
  borderRadius: '50%',
  position: 'relative',
  overflow: 'hidden',
  transition: `box-shadow ${duration.Fast} ${easing.Standard}`,
  boxShadow: `0 0 0 ${toRem(3)} transparent`,
});

export const speaking = style({
  animation: `${pulse} 1200ms ease-in-out infinite`,
  '@media': {
    '(prefers-reduced-motion: reduce)': {
      animation: 'none',
      boxShadow: `0 0 0 ${toRem(3)} ${color.Primary.Main}`,
    },
  },
});

export const personName = style({
  maxWidth: '100%',
  fontSize: toRem(14),
  fontWeight: 500,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const controls = style({
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'flex-start',
  gap: toRem(18),
  padding: `${toRem(16)} ${toRem(16)} ${toRem(28)}`,
});

export const control = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(6),
  fontSize: toRem(12),
  color: onPetrolMuted,
});

export const controlButton = style({
  ...resetButton,
  width: toRem(60),
  height: toRem(60),
  borderRadius: '50%',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: onPetrol,
  backgroundColor: 'rgba(255, 255, 255, 0.14)',
  transition: `background-color ${duration.Fast} ${easing.Standard}, transform ${duration.Fast} ${easing.Standard}`,
  selectors: {
    '&:focus-visible': focusRing,
    '&:active': { transform: 'scale(0.94)' },
    '&[aria-pressed="false"]': { backgroundColor: onPetrol, color: rimpoSidebar },
    '&:disabled': { opacity: 0.5 },
  },
});

export const controlTone = styleVariants({
  leave: { backgroundColor: leaveRed, color: '#fff' },
  accept: { backgroundColor: '#2EA66B', color: '#fff' },
});

/* Minimized bar above the screen */

export const callBar = style({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(10),
  width: '100%',
  paddingTop: 'var(--phone-top, 0px)',
  paddingLeft: toRem(12),
  paddingRight: toRem(4),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  vars: { '--call-face-ring': color.Primary.Main },
});

export const callBarRow = style({
  ...resetButton,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(10),
  minHeight: toRem(44),
  flexGrow: 1,
  minWidth: 0,
});

export const callBarText = style({
  flexGrow: 1,
  minWidth: 0,
  fontSize: toRem(14),
  fontWeight: 600,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  fontVariantNumeric: 'tabular-nums',
  textAlign: 'start',
});

/* Incoming call */

export const incoming = style([
  callScreen,
  { zIndex: 360, alignItems: 'center', justifyContent: 'space-between', textAlign: 'center' },
]);

export const incomingTop = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(16),
  paddingTop: toRem(72),
  paddingInline: toRem(24),
});

export const incomingLabel = style({ fontSize: toRem(15), color: onPetrolMuted });
export const incomingName = style({ fontSize: toRem(26), fontWeight: 600, lineHeight: toRem(32) });
export const incomingWarn = style({ fontSize: toRem(14), color: '#FFB4A9', maxWidth: toRem(280) });

export const incomingActions = style({
  display: 'flex',
  justifyContent: 'center',
  gap: toRem(72),
  paddingBottom: toRem(64),
});

/* A call starting in a room: a card at the top */

export const notice = style({
  position: 'fixed',
  zIndex: 360,
  top: `calc(var(--phone-top, 0px) + ${toRem(8)})`,
  left: toRem(8),
  right: toRem(8),
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  padding: `${toRem(12)} ${toRem(12)} ${toRem(12)} ${toRem(14)}`,
  borderRadius: toRem(20),
  backgroundColor: rimpoSidebar,
  color: onPetrol,
  boxShadow: `0 ${toRem(8)} ${toRem(24)} rgba(0, 0, 0, 0.28)`,
  vars: { '--call-face-ring': rimpoSidebar },
});

export const noticeFace = style([face, { boxShadow: 'none' }]);

export const noticeText = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  fontSize: toRem(14),
  lineHeight: toRem(18),
});

export const noticeTitle = style({
  fontWeight: 600,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const noticeSub = style({
  color: onPetrolMuted,
  fontSize: toRem(13),
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const noticeIgnore = style({
  ...resetButton,
  flexShrink: 0,
  height: toRem(36),
  padding: `0 ${toRem(10)}`,
  borderRadius: toRem(18),
  color: onPetrolMuted,
  fontSize: toRem(14),
  fontWeight: 600,
  selectors: { '&:focus-visible': focusRing },
});
