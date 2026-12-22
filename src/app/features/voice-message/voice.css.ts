import { globalStyle, style } from '@vanilla-extract/css';
import { DefaultReset, color, config, toRem } from 'folds';
import { duration, easing, MOTION_OK, Pressable } from '../../styles/Motion.css';

const focusRing = {
  '&:focus-visible': {
    outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
    outlineOffset: toRem(1),
  },
};
/** Secondary text on the composer and message surfaces: at least 4.5:1. */
const muted = `color-mix(in srgb, ${color.SurfaceVariant.OnContainer} 72%, ${color.SurfaceVariant.Container})`;
const hairline = `${config.borderWidth.B300} solid ${color.SurfaceVariant.ContainerLine}`;

const button = style([
  DefaultReset,
  Pressable,
  {
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    cursor: 'pointer',
    WebkitTapHighlightColor: 'transparent',
    selectors: focusRing,
  },
]);

export const Time = style({
  flexShrink: 0,
  fontSize: toRem(13),
  lineHeight: toRem(20),
  fontVariantNumeric: 'tabular-nums',
  color: muted,
});

/* The message in the timeline */

export const Message = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: toRem(10),
  boxSizing: 'border-box',
  width: toRem(340),
  maxWidth: '100%',
  minHeight: toRem(52),
  marginTop: toRem(4),
  padding: `${toRem(6)} ${toRem(8)}`,
  borderRadius: toRem(12),
  border: hairline,
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
});

export const PlayButton = style([
  button,
  {
    position: 'relative',
    width: toRem(36),
    height: toRem(36),
    borderRadius: '50%',
    backgroundColor: color.Primary.Main,
    color: color.Primary.OnMain,
    selectors: {
      '&:hover': { backgroundColor: color.Primary.MainHover },
      '&:active': { backgroundColor: color.Primary.MainActive },
      // 48 px to touch around the 36 px circle.
      'body.phone-ui &::after': { content: '""', position: 'absolute', inset: toRem(-6) },
    },
  },
]);

// The outlined triangle and bars read better solid at this size.
globalStyle(`${PlayButton} svg g`, { fill: 'currentColor' });

export const Scrubber = style({
  flexGrow: 1,
  minWidth: 0,
  height: toRem(32),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: toRem(1),
  borderRadius: toRem(6),
  cursor: 'pointer',
  // Up and down still scroll the timeline.
  touchAction: 'pan-y',
  WebkitTapHighlightColor: 'transparent',
  selectors: focusRing,
});

export const Bar = style({
  flex: '0 1 auto',
  width: toRem(3),
  minWidth: toRem(1),
  borderRadius: toRem(2),
  backgroundColor: `color-mix(in srgb, ${color.SurfaceVariant.OnContainer} 34%, ${color.SurfaceVariant.Container})`,
  pointerEvents: 'none',
  selectors: { '&[data-played]': { backgroundColor: color.Primary.Main } },
});

export const Speed = style([
  button,
  {
    minWidth: toRem(40),
    height: toRem(32),
    padding: `0 ${toRem(6)}`,
    borderRadius: toRem(8),
    background: 'none',
    color: muted,
    fontSize: toRem(13),
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    selectors: {
      '&:hover': { backgroundColor: color.SurfaceVariant.ContainerHover },
      'body.phone-ui &': { height: toRem(40), minWidth: toRem(44) },
    },
  },
]);

export const SpeedWide = style({ color: color.Primary.Main });

export const MessageError = style({
  flexGrow: 1,
  minWidth: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: color.Critical.Main,
});

/* The composer */

/** The composer's row: the bar covers it. */
export const VoiceHost = style({ position: 'relative' });

export const VoiceBar = style({
  position: 'absolute',
  left: 0,
  right: 0,
  bottom: 0,
  minHeight: '100%',
  zIndex: 1,
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
  // Holds focus only while there is nothing to press yet.
  outline: 'none',
});
export const BarDesktop = style({
  borderRadius: toRem(8),
  boxShadow: `inset 0 0 0 ${config.borderWidth.B300} ${color.SurfaceVariant.ContainerLine}`,
  padding: toRem(8),
});
export const BarPhone = style({ borderRadius: toRem(24) });

export const Row = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  minWidth: 0,
  selectors: { [`${BarPhone} &`]: { gap: toRem(2), minHeight: toRem(48) } },
});

export const Caption = style({
  margin: 0,
  padding: `${toRem(4)} ${toRem(8)} 0`,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: muted,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  selectors: { [`${BarPhone} &`]: { padding: `${toRem(8)} ${toRem(16)} 0` } },
});
export const CaptionFailed = style({ color: color.Critical.Main });

export const BarButton = style([
  button,
  {
    width: toRem(32),
    height: toRem(32),
    borderRadius: toRem(8),
    background: 'none',
    color: color.SurfaceVariant.OnContainer,
    selectors: {
      '&:hover': { backgroundColor: color.SurfaceVariant.ContainerHover },
      '&:active': { backgroundColor: color.SurfaceVariant.ContainerActive },
      [`${BarPhone} &`]: { width: toRem(48), height: toRem(48), borderRadius: '50%' },
    },
  },
]);
export const BarButtonMain = style({
  selectors: {
    '&&': { backgroundColor: color.Primary.Main, color: color.Primary.OnMain },
    '&&:hover': { backgroundColor: color.Primary.MainHover },
    '&&:active': { backgroundColor: color.Primary.MainActive },
  },
});

export const TextButton = style([
  button,
  {
    height: toRem(32),
    padding: `0 ${toRem(12)}`,
    borderRadius: toRem(8),
    backgroundColor: color.Primary.Container,
    color: color.Primary.OnContainer,
    fontSize: toRem(14),
    fontWeight: 600,
    whiteSpace: 'nowrap',
    selectors: {
      '&:hover': { backgroundColor: color.Primary.ContainerHover },
      [`${BarPhone} &`]: { height: toRem(40), borderRadius: toRem(20) },
    },
  },
]);

export const Clock = style({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  padding: `0 ${toRem(4)}`,
  selectors: { [`${VoiceBar}[data-held] &`]: { paddingLeft: toRem(18) } },
});
export const RecordingDot = style({
  width: toRem(8),
  height: toRem(8),
  borderRadius: '50%',
  backgroundColor: color.Critical.Main,
});

export const Levels = style({
  flexGrow: 1,
  minWidth: 0,
  height: toRem(28),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: toRem(2),
  overflow: 'hidden',
});
export const LiveBar = style({
  flexShrink: 0,
  width: toRem(3),
  borderRadius: toRem(2),
  backgroundColor: color.Primary.Main,
});

export const Review = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(10),
  selectors: { [`${BarPhone} &`]: { gap: toRem(8), paddingRight: toRem(4) } },
});

export const Sending = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  paddingRight: toRem(16),
});
export const SendingText = style({ flexShrink: 0, fontSize: toRem(14), color: muted });
export const Progress = style({
  flexGrow: 1,
  height: toRem(4),
  borderRadius: toRem(2),
  overflow: 'hidden',
  backgroundColor: color.SurfaceVariant.ContainerActive,
});
export const ProgressFill = style({
  display: 'block',
  height: '100%',
  borderRadius: toRem(2),
  backgroundColor: color.Primary.Main,
  transformOrigin: 'left',
  '@media': { [MOTION_OK]: { transition: `transform ${duration.Base} ${easing.Standard}` } },
});

/** Shown late: once the permission is given, the microphone opens faster than this. */
export const Waiting = style({
  padding: `0 ${toRem(4)}`,
  fontSize: toRem(14),
  color: muted,
  selectors: {
    '&&': { animationDelay: '400ms' },
    [`${VoiceBar}[data-held] &`]: { paddingLeft: toRem(18) },
  },
});

export const ProblemIcon = style({ flexShrink: 0, margin: `0 ${toRem(4)} 0 ${toRem(8)}` });
export const Problem = style({
  flexGrow: 1,
  minWidth: 0,
  margin: 0,
  padding: `${toRem(6)} 0`,
  fontSize: toRem(13),
  lineHeight: toRem(18),
});

/** Phones: the round button where Send appears once there is text. */
export const PhoneMic = style([
  button,
  {
    position: 'relative',
    width: toRem(48),
    height: toRem(48),
    borderRadius: '50%',
    backgroundColor: color.Primary.Container,
    color: color.Primary.OnContainer,
    touchAction: 'none',
    userSelect: 'none',
    WebkitTouchCallout: 'none',
    selectors: {
      // Over the bar, under the finger.
      '&&[data-held]': {
        zIndex: 2,
        backgroundColor: color.Primary.Main,
        color: color.Primary.OnMain,
        transform:
          'translate(calc(var(--voice-slide-x, 0px) * 0.35), calc(var(--voice-slide-y, 0px) * 0.35)) scale(1.18)',
      },
      '&[data-covered]': { visibility: 'hidden' },
    },
  },
]);

/** Follows the finger, and fades as it nears the edge where the recording is dropped. */
export const SlideHint = style({
  flexGrow: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: toRem(4),
  // Room for the button that stays under the finger.
  paddingRight: toRem(60),
  fontSize: toRem(14),
  color: muted,
  transform: 'translateX(calc(var(--voice-slide-x, 0px) * 0.6))',
});

/** Above the button: where to slide to keep recording without the finger. */
export const LockHint = style({
  position: 'absolute',
  right: toRem(4),
  bottom: `calc(100% + ${toRem(20)})`,
  width: toRem(40),
  padding: `${toRem(10)} 0 ${toRem(6)}`,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(4),
  borderRadius: toRem(20),
  border: hairline,
  backgroundColor: color.Surface.Container,
  color: muted,
  transform: 'translateY(calc(var(--voice-slide-y, 0px) * 0.2))',
});

export const Announcer = style({
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
});

// In the composer Send is the main action, so Play is a tint. On desktop it is as tall as the
// other controls, and the bar keeps its height.
globalStyle(`${VoiceBar} ${PlayButton}`, {
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
});
globalStyle(`${BarDesktop} ${PlayButton}`, { width: toRem(32), height: toRem(32) });
