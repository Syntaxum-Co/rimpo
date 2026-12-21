import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { Pressable } from '../../styles/Motion.css';

export const HeaderAvatar = style({
  width: toRem(32),
  height: toRem(32),
});

export const HeaderName = style({
  fontSize: toRem(16),
  fontWeight: config.fontWeight.W600,
});

/** The line under the name: presence, who can read, then the topic, which gives way first. */
export const HeaderFacts = style({
  minWidth: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: `color-mix(in srgb, ${color.Surface.OnContainer} 72%, transparent)`,
  whiteSpace: 'nowrap',
});

export const HeaderFact = style({
  flexShrink: 0,
  selectors: {
    '&::after': { content: '"·"', padding: `0 ${toRem(6)} 0 ${toRem(6)}` },
  },
});

export const HeaderTopic = style({
  flex: `1 1 ${toRem(0)}`,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  minWidth: 0,
  maxWidth: '100%',
  color: 'inherit',
  borderRadius: toRem(4),
  selectors: {
    '&::before': { content: '"·"', padding: `0 ${toRem(6)} 0 0` },
    '&:hover': {
      cursor: 'pointer',
      color: color.Surface.OnContainer,
    },
  },
});

export const HeaderAction = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: toRem(6),
    flexShrink: 0,
    minWidth: toRem(36),
    height: toRem(36),
    padding: `0 ${toRem(8)}`,
    borderRadius: toRem(8),
    backgroundColor: 'transparent',
    color: `color-mix(in srgb, ${color.Surface.OnContainer} 78%, transparent)`,
    cursor: 'pointer',
    selectors: {
      '&:hover:not(:disabled)': {
        backgroundColor: color.Surface.ContainerHover,
        color: color.Surface.OnContainer,
      },
      '&[aria-pressed=true]': {
        backgroundColor: color.Primary.Container,
        color: color.Primary.OnContainer,
      },
      '&:disabled': { opacity: config.opacity.Disabled, cursor: 'not-allowed' },
    },
  },
]);

export const HeaderCount = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: config.fontWeight.W500,
  fontVariantNumeric: 'tabular-nums',
});
