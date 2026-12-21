import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { Pressable } from '../../styles/Motion.css';

export const AccessButton = style([
  DefaultReset,
  FocusOutline,
  Pressable,
  {
    display: 'inline-flex',
    alignItems: 'center',
    gap: config.space.S100,
    minWidth: 0,
    // Taller than its text, so it is easy to hit without moving the lines apart.
    padding: `${toRem(6)} ${toRem(6)}`,
    margin: `${toRem(-6)} 0 ${toRem(-6)} ${toRem(-6)}`,
    borderRadius: toRem(8),
    color: 'inherit',
    fontSize: toRem(13),
    lineHeight: toRem(18),
    cursor: 'pointer',
    selectors: {
      '&:hover, &[aria-expanded=true]': { color: color.Surface.OnContainer },
    },
  },
]);

export const AccessPanel = style({
  width: toRem(340),
  maxWidth: 'calc(100vw - 2rem)',
  padding: config.space.S400,
  borderRadius: toRem(12),
  border: `${config.borderWidth.B300} solid ${color.Surface.ContainerLine}`,
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  boxShadow: `0 ${toRem(6)} ${toRem(24)} rgba(0, 0, 0, 0.14)`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

export const AccessTitle = style({ fontWeight: config.fontWeight.W600 });

export const AccessFacts = style({ margin: 0 });

export const AccessLabel = style({
  marginTop: config.space.S300,
  fontSize: toRem(12),
  lineHeight: toRem(16),
  opacity: config.opacity.P300,
});

export const AccessText = style({ margin: 0, overflowWrap: 'anywhere' });
