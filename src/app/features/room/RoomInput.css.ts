import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';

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
