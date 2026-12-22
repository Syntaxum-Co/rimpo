import { style } from '@vanilla-extract/css';
import { color, config, DefaultReset, toRem } from 'folds';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';

// A soft card just above the page: barely tinted, a hairline, a shadow that hardly shows.
const raised = `0 ${toRem(1)} ${toRem(2)} rgba(0, 0, 0, 0.04), 0 ${toRem(4)} ${toRem(
  16
)} rgba(0, 0, 0, 0.05)`;

export const Editor = style([
  DefaultReset,
  {
    backgroundColor: `color-mix(in srgb, ${color.SurfaceVariant.Container} 35%, ${color.Surface.Container})`,
    color: color.SurfaceVariant.OnContainer,
    boxShadow: `inset 0 0 0 ${config.borderWidth.B300} ${color.SurfaceVariant.ContainerLine}, ${raised}`,
    borderRadius: toRem(12),
    overflow: 'hidden',
    '@media': {
      [MOTION_OK]: { transition: `box-shadow ${duration.Fast} ${easing.Standard}` },
    },
    selectors: {
      '&:focus-within': {
        boxShadow: `inset 0 0 0 ${config.borderWidth.B300} ${color.Primary.Main}, ${raised}`,
      },
    },
  },
]);

export const EditorOptions = style([
  DefaultReset,
  {
    padding: config.space.S200,
  },
]);

export const EditorTextareaScroll = style({});

export const EditorTextarea = style([
  DefaultReset,
  {
    flexGrow: 1,
    height: '100%',
    padding: `${toRem(13)} ${toRem(1)}`,
    selectors: {
      [`${EditorTextareaScroll}:first-child &`]: {
        paddingLeft: toRem(13),
      },
      [`${EditorTextareaScroll}:last-child &`]: {
        paddingRight: toRem(13),
      },
      '&:focus': {
        outline: 'none',
      },
    },
  },
]);

export const EditorPlaceholderContainer = style([
  DefaultReset,
  {
    opacity: config.opacity.Placeholder,
    pointerEvents: 'none',
    userSelect: 'none',
  },
]);

export const EditorPlaceholderTextVisual = style([
  DefaultReset,
  {
    display: 'block',
    paddingTop: toRem(13),
    paddingLeft: toRem(1),
  },
]);

export const EditorToolbarBase = style({
  padding: `0 ${config.borderWidth.B300}`,
});

export const EditorToolbar = style({
  padding: config.space.S100,
});

export const MarkdownBtnBox = style({
  paddingRight: config.space.S100,
});
