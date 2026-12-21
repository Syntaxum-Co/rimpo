import { globalStyle, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { phoneFieldLine, phoneMuted } from '../../styles/phoneTokens.css';
import { EditorOptions } from '../../components/editor/Editor.css';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';

/* Phone composer (RoomInput `phone` variant). Desktop and tablet never get these classes. */

/** The bar pinned above the keyboard; its color is also the system navigation bar color. */
export const PhoneComposer = style({
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  borderTop: `${toRem(1)} solid ${color.Surface.ContainerLine}`,
  padding: toRem(8),
});

export const PhoneComposerRow = style({
  display: 'flex',
  alignItems: 'flex-end',
  gap: toRem(8),
});

/** The rounded field: 48 dp tall, grows to five lines. */
export const PhoneComposerField = style({
  flexGrow: 1,
  minWidth: 0,
  minHeight: toRem(48),
  borderRadius: toRem(24),
  boxShadow: 'none',
  fontSize: toRem(15),
  lineHeight: toRem(22),
  selectors: {
    // A filled pill: the caret and the keyboard show focus. The editor's inset focus ring
    // would only show as a mint arc along the rounded top edge.
    '&&:focus-within': { boxShadow: 'none' },
  },
});

// The field's buttons fill its 48 dp height, so their slot needs no padding of its own.
globalStyle(`${PhoneComposerField} ${EditorOptions}`, {
  padding: 0,
  gap: 0,
});

/** Emoji and Attach: a 48 dp touch target around the small glyph. */
export const PhoneComposerIcon = style({
  selectors: {
    '&&': {
      width: toRem(48),
      height: toRem(48),
      borderRadius: toRem(24),
    },
  },
});

export const PhoneSendButton = style({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(48),
  height: toRem(48),
  padding: 0,
  border: 'none',
  borderRadius: '50%',
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  cursor: 'default',
  selectors: {
    '&:focus-visible': {
      outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(2),
    },
  },
});

/** Holds the composer (or tombstone) above the keyboard, or above the navigation bar. */
export const PhoneComposerDock = style({
  flexShrink: 0,
  backgroundColor: color.Surface.Container,
  paddingBottom: 'max(var(--rimpo-inset-ime, 0px), var(--phone-bottom, 0px))',
});

/** The thread composer's "Also send to the room" choice: a 48 dp row with a switch. */
export const PhoneAlsoSend = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  width: '100%',
  minHeight: toRem(48),
  padding: `0 ${toRem(8)}`,
  border: 'none',
  borderRadius: toRem(12),
  background: 'none',
  color: color.Surface.OnContainer,
  font: 'inherit',
  textAlign: 'left',
  cursor: 'default',
  WebkitTapHighlightColor: 'transparent',
  selectors: {
    '&:focus-visible': {
      outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(-2),
    },
  },
});

export const PhoneAlsoSendLabel = style({
  flexGrow: 1,
  minWidth: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
});

/** A switch in the Material 3 shape: 52 × 32 track, a thumb that grows when on. */
export const PhoneSwitch = style({
  position: 'relative',
  flexShrink: 0,
  width: toRem(52),
  height: toRem(32),
  borderRadius: toRem(16),
  border: `${toRem(2)} solid ${phoneFieldLine}`,
  backgroundColor: 'transparent',
  selectors: {
    '&::after': {
      content: '""',
      position: 'absolute',
      top: '50%',
      left: toRem(6),
      width: toRem(16),
      height: toRem(16),
      borderRadius: '50%',
      backgroundColor: phoneFieldLine,
      transform: 'translateY(-50%)',
    },
    [`${PhoneAlsoSend}[aria-checked="true"] &`]: {
      borderColor: color.Primary.Main,
      backgroundColor: color.Primary.Main,
    },
    [`${PhoneAlsoSend}[aria-checked="true"] &::after`]: {
      left: toRem(22),
      width: toRem(24),
      height: toRem(24),
      backgroundColor: color.Primary.OnMain,
    },
  },
  '@media': {
    [MOTION_OK]: {
      transition: `background-color ${duration.Fast} ${easing.Standard}, border-color ${duration.Fast} ${easing.Standard}`,
      selectors: {
        '&::after': { transition: `all ${duration.Fast} ${easing.Standard}` },
      },
    },
  },
});
