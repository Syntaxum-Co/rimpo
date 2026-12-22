import { style } from '@vanilla-extract/css';
import { DefaultReset, color, config, toRem } from 'folds';
import { MOTION_OK, duration, easing } from '../../../styles/Motion.css';

export const MessageBase = style({
  position: 'relative',
});
export const MessageBaseBubbleCollapsed = style({
  paddingTop: 0,
});

export const MessageOptionsBase = style([
  DefaultReset,
  {
    position: 'absolute',
    top: toRem(-30),
    right: config.space.S200,
    zIndex: 1,
  },
]);
export const MessageOptionsBar = style([
  DefaultReset,
  {
    padding: config.space.S100,
    backgroundColor: color.Surface.Container,
    color: color.Surface.OnContainer,
    border: `${config.borderWidth.B300} solid ${color.Surface.ContainerLine}`,
    borderRadius: toRem(12),
    boxShadow: `0 ${toRem(2)} ${toRem(10)} rgba(0, 0, 0, 0.1)`,
  },
]);

export const CollapsedTime = style({
  display: 'block',
  width: '100%',
  paddingTop: toRem(3),
  fontSize: toRem(11),
  textAlign: 'center',
  whiteSpace: 'nowrap',
  fontVariantNumeric: 'tabular-nums',
  visibility: 'hidden',
  selectors: {
    [`${MessageBase}:hover &, ${MessageBase}:focus-within &`]: {
      visibility: 'visible',
    },
  },
});

export const BubbleAvatarBase = style({
  paddingTop: 0,
});

export const MessageAvatar = style({
  cursor: 'pointer',
});

export const MessageQuickReaction = style({
  minWidth: toRem(32),
});

export const MessageMenu = style({
  minWidth: toRem(208),
  borderRadius: toRem(12),
});

export const MessageMenuGroup = style({
  gap: toRem(2),
  padding: config.space.S100,
});

export const MessageMenuItemText = style({
  flexGrow: 1,
});

/** Said to screen readers, not shown. */
export const SrOnly = style({
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
});

export const ReactionsContainer = style({
  selectors: {
    '&:empty': {
      display: 'none',
    },
  },
});

export const ReactionsTooltipText = style({
  wordBreak: 'break-word',
});

/* Phones (Message `onPhoneActions`) */

/**
 * The agent report as an inset card, one step off the room's surface, with a hairline and a
 * mint title row.
 */
export const PhoneAgentCard = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(6),
  marginTop: toRem(4),
  padding: `${toRem(12)} ${toRem(14)}`,
  border: `${toRem(1)} solid ${color.SurfaceVariant.ContainerLine}`,
  borderRadius: toRem(14),
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
});

export const PhoneAgentCardTitle = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  minWidth: 0,
  color: color.Primary.Main,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: 650,
});

/** The body of a message the server has not accepted yet: faded until it is. */
export const MessagePending = style({
  opacity: 0.6,
  '@media': {
    [MOTION_OK]: { transition: `opacity ${duration.Fast} ${easing.Standard}` },
  },
});

export const SendStatus = style({
  marginTop: config.space.S100,
  color: color.SurfaceVariant.OnContainer,
});
