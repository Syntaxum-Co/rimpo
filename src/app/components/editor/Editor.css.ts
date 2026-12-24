import { style, styleVariants } from '@vanilla-extract/css';
import { color, config, DefaultReset, toRem } from 'folds';
import { MarkdownStyle } from '../../plugins/markdown/scan';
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

const codeText = {
  fontFamily: 'var(--font-mono)',
  fontSize: '0.93em',
  // The other font's own measures would make the line taller.
  lineHeight: 0,
  backgroundColor: color.SurfaceVariant.Container,
};
const underline = style({ textDecorationLine: 'underline' });

/** Markdown while it is typed. No style changes the size of the text, so that lines stay put. */
export const MarkdownText = styleVariants({
  [MarkdownStyle.Bold]: { fontWeight: config.fontWeight.W700 },
  [MarkdownStyle.Italic]: { fontStyle: 'italic' },
  [MarkdownStyle.Underline]: [underline],
  [MarkdownStyle.Strike]: {
    textDecorationLine: 'line-through',
    selectors: { [`&${underline}`]: { textDecorationLine: 'underline line-through' } },
  },
  [MarkdownStyle.Code]: codeText,
  [MarkdownStyle.CodeBlock]: codeText,
  [MarkdownStyle.Spoiler]: {
    backgroundColor: color.SurfaceVariant.ContainerActive,
    borderRadius: config.radii.R300,
  },
  [MarkdownStyle.Link]: [underline, { color: color.Primary.Main }],
  [MarkdownStyle.Heading]: { fontWeight: config.fontWeight.W700 },
  [MarkdownStyle.Quote]: { fontStyle: 'italic' },
  [MarkdownStyle.List]: {},
  // Last, over the style of the text the symbols belong to.
  [MarkdownStyle.Mark]: {
    opacity: config.opacity.Placeholder,
    fontWeight: config.fontWeight.W400,
    textDecorationLine: 'none',
  },
});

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

/** A row of 48 dp buttons at the top of the phone's field. */
export const SelectionToolbar = style({
  display: 'flex',
  padding: `0 ${toRem(8)}`,
});

export const SelectionToolbarButton = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(48),
  height: toRem(48),
  padding: 0,
  border: 'none',
  borderRadius: toRem(24),
  background: 'none',
  color: 'inherit',
  cursor: 'default',
  WebkitTapHighlightColor: 'transparent',
  selectors: {
    '&:active': { backgroundColor: color.SurfaceVariant.ContainerActive },
    '&[aria-pressed=true]': {
      backgroundColor: color.Primary.Container,
      color: color.Primary.OnContainer,
    },
    '&:focus-visible': {
      outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(-2),
    },
  },
});
