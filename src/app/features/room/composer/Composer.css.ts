import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { IconLift, Pressable } from '../../../styles/Motion.css';

/** The row under the text: things to add, ways to write, then who to ask and send. */
export const ComposerActions = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(2),
  padding: `0 ${toRem(6)} ${toRem(6)}`,
});

export const ComposerDivider = style({
  flexShrink: 0,
  width: toRem(1),
  height: toRem(16),
  margin: `0 ${toRem(6)}`,
  backgroundColor: color.SurfaceVariant.ContainerLine,
});

export const ComposerSpace = style({ flexGrow: 1 });

export const ComposerButton = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  IconLift,
  {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: toRem(6),
    flexShrink: 0,
    minWidth: toRem(32),
    height: toRem(32),
    padding: `0 ${toRem(6)}`,
    borderRadius: toRem(8),
    backgroundColor: 'transparent',
    color: `color-mix(in srgb, ${color.SurfaceVariant.OnContainer} 76%, transparent)`,
    fontSize: toRem(13),
    lineHeight: toRem(18),
    fontWeight: config.fontWeight.W500,
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    selectors: {
      '&:hover': {
        backgroundColor: color.SurfaceVariant.ContainerHover,
        color: color.SurfaceVariant.OnContainer,
      },
      '&[aria-pressed=true]': {
        backgroundColor: color.Primary.Container,
        color: color.Primary.OnContainer,
      },
    },
  },
]);

/** Send: quiet while there is nothing to send. */
export const SendButton = style({
  marginLeft: toRem(4),
  minWidth: toRem(36),
  selectors: {
    '&[data-ready]': {
      backgroundColor: color.Primary.Main,
      color: color.Primary.OnMain,
    },
    '&[data-ready]:hover': {
      backgroundColor: color.Primary.MainHover,
      color: color.Primary.OnMain,
    },
    '&:not([data-ready])': {
      backgroundColor: 'transparent',
      color: `color-mix(in srgb, ${color.SurfaceVariant.OnContainer} 45%, transparent)`,
      cursor: 'default',
    },
  },
});
