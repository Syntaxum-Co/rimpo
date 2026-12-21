import { globalStyle, keyframes, style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

export const WelcomeRoot = style({
  position: 'relative',
  isolation: 'isolate',
  minHeight: '100%',
});

export const WelcomeContent = style({
  position: 'relative',
  zIndex: 1,
  width: '100%',
  maxWidth: toRem(720),
  margin: '0 auto',
  padding: `${toRem(64)} ${config.space.S500} ${toRem(40)}`,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(28),
  selectors: {
    '&[data-compact=true]': {
      maxWidth: toRem(880),
      paddingTop: toRem(40),
      gap: toRem(24),
    },
  },
  '@media': {
    'screen and (max-width: 750px)': {
      paddingTop: toRem(40),
      paddingLeft: config.space.S400,
      paddingRight: config.space.S400,
    },
  },
});

const rise = keyframes({
  from: { opacity: 0, transform: 'translateY(8px)' },
  to: { opacity: 1, transform: 'translateY(0)' },
});

export const Reveal = style({
  animation: `${rise} 320ms ease-out both`,
  '@media': {
    '(prefers-reduced-motion: reduce)': { animation: 'none' },
  },
});

export const Greeting = style({
  margin: 0,
  fontSize: toRem(28),
  lineHeight: 1.2,
  fontWeight: 600,
  letterSpacing: '-0.015em',
  color: color.Background.OnContainer,
});

export const Subtitle = style({
  margin: 0,
  fontSize: toRem(15),
  lineHeight: 1.5,
  color: color.Background.OnContainer,
  opacity: 0.7,
});

export const ServerChip = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: toRem(6),
  padding: `${toRem(2)} ${toRem(10)}`,
  borderRadius: toRem(999),
  border: `1px solid ${color.Surface.ContainerLine}`,
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  fontSize: toRem(12),
  maxWidth: '100%',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
});

export const ServerDot = style({
  width: toRem(7),
  height: toRem(7),
  borderRadius: '50%',
  flexShrink: 0,
  backgroundColor: color.Success.Main,
});

export const Card = style({
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  border: `1px solid ${color.Surface.ContainerLine}`,
  borderRadius: toRem(12),
});

export const ChecklistHeader = style({
  padding: `${toRem(16)} ${toRem(16)} ${toRem(12)}`,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(10),
});

export const Progress = style({
  height: toRem(4),
  borderRadius: toRem(4),
  backgroundColor: color.SurfaceVariant.Container,
  overflow: 'hidden',
});

export const ProgressBar = style({
  height: '100%',
  borderRadius: toRem(4),
  backgroundColor: color.Primary.Main,
  transition: 'width 400ms ease-out',
  '@media': {
    '(prefers-reduced-motion: reduce)': { transition: 'none' },
  },
});

export const ChecklistList = style({
  listStyle: 'none',
  margin: 0,
  padding: `0 ${toRem(6)} ${toRem(6)}`,
});

export const ChecklistItem = style({
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  padding: `${toRem(10)} ${toRem(10)}`,
  borderRadius: toRem(8),
  border: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
  selectors: {
    '&:hover': { backgroundColor: color.Surface.ContainerHover },
    '&:focus-visible': {
      outline: `2px solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(-2),
    },
    '&[data-done="true"]': { cursor: 'default' },
    '&[data-done="true"]:hover': { backgroundColor: 'transparent' },
  },
});

export const CheckCircle = style({
  width: toRem(20),
  height: toRem(20),
  flexShrink: 0,
  borderRadius: '50%',
  border: `1.5px solid ${color.Surface.ContainerLine}`,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: color.Primary.OnMain,
  selectors: {
    '&[data-done="true"]': {
      borderColor: color.Primary.Main,
      backgroundColor: color.Primary.Main,
    },
  },
});

export const ChecklistLabel = style({
  flexGrow: 1,
  minWidth: 0,
  fontSize: toRem(14),
  selectors: {
    '[data-done="true"] &': {
      textDecoration: 'line-through',
      opacity: 0.55,
    },
  },
});

export const ChecklistHint = style({
  display: 'block',
  fontSize: toRem(12),
  opacity: 0.7,
  marginTop: toRem(2),
});

export const DoneLine = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(10),
  padding: `${toRem(10)} ${toRem(14)}`,
  fontSize: toRem(13),
});

export const FeatureGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: toRem(12),
  '@media': {
    'screen and (max-width: 750px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
});

export const FeatureCard = style([
  Card,
  {
    padding: toRem(16),
    display: 'flex',
    flexDirection: 'column',
    gap: toRem(8),
    transition: 'border-color 150ms ease, transform 150ms ease',
    selectors: {
      '&:hover, &:focus-within': {
        borderColor: color.Primary.Main,
        transform: 'translateY(-1px)',
      },
    },
    '@media': {
      '(prefers-reduced-motion: reduce)': {
        transition: 'border-color 150ms ease',
        selectors: { '&:hover, &:focus-within': { transform: 'none' } },
      },
    },
  },
]);

export const FeatureIcon = style({
  width: toRem(36),
  height: toRem(36),
  borderRadius: toRem(8),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
  marginBottom: toRem(4),
});

export const FeatureTitle = style({
  margin: 0,
  fontSize: toRem(15),
  fontWeight: 600,
});

export const FeatureText = style({
  margin: 0,
  flexGrow: 1,
  fontSize: toRem(13),
  lineHeight: 1.5,
  opacity: 0.72,
});

export const TextAction = style({
  alignSelf: 'flex-start',
  display: 'inline-flex',
  alignItems: 'center',
  gap: toRem(4),
  padding: 0,
  border: 'none',
  background: 'none',
  color: color.Primary.Main,
  font: 'inherit',
  fontSize: toRem(13),
  fontWeight: 600,
  cursor: 'pointer',
  textDecoration: 'none',
  borderRadius: toRem(4),
  selectors: {
    '&:hover': { textDecoration: 'underline' },
    '&:focus-visible': { outline: `2px solid ${color.Other.FocusRing}`, outlineOffset: toRem(2) },
  },
});

export const Footer = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: toRem(6),
  fontSize: toRem(12),
  opacity: 0.6,
  fontVariantNumeric: 'tabular-nums',
});

globalStyle(`${Footer} a`, { color: 'inherit' });

export const Kbd = style({
  fontFamily: 'var(--font-mono)',
  fontSize: toRem(11),
  padding: `0 ${toRem(4)}`,
  borderRadius: toRem(4),
  border: `1px solid ${color.Surface.ContainerLine}`,
  backgroundColor: color.Surface.Container,
});

export const VisuallyHiddenInline = style({
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
});

/** Two lists side by side when there is room for them, else one over the other. */
export const StartGrid = style({
  display: 'grid',
  gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${toRem(320)}), 1fr))`,
  gap: toRem(16),
  alignItems: 'start',
});

export const StartHeader = style({
  display: 'flex',
  alignItems: 'center',
  padding: `${toRem(12)} ${toRem(16)} ${toRem(6)}`,
});

export const StartList = style({
  listStyle: 'none',
  margin: 0,
  padding: `0 ${toRem(6)} ${toRem(6)}`,
});

export const StartRow = style({
  width: '100%',
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  alignItems: 'center',
  gap: toRem(12),
  padding: `${toRem(8)} ${toRem(10)}`,
  borderRadius: toRem(8),
  color: 'inherit',
  textDecoration: 'none',
  cursor: 'pointer',
  selectors: {
    '&:hover': { backgroundColor: color.Surface.ContainerHover, textDecoration: 'none' },
    '&:focus-visible': {
      outline: `2px solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(-2),
    },
  },
});

export const StartLine = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  minWidth: 0,
});

export const StartName = style({
  fontSize: toRem(14),
  lineHeight: toRem(20),
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  selectors: {
    '[data-unread=true] &': { fontWeight: config.fontWeight.W600 },
  },
});

/** The space, preview and time of a row: muted, and over 4.5:1 on the card in both themes. */
export const StartMeta = style({
  minWidth: 0,
  flexShrink: 1,
  fontSize: toRem(12),
  lineHeight: toRem(18),
  opacity: 0.72,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const StartGrow = style({ flexGrow: 1 });
export const StartFixed = style({ flexShrink: 0, fontVariantNumeric: 'tabular-nums' });

export const StartMore = style({
  margin: 0,
  padding: `${toRem(4)} ${toRem(16)} ${toRem(12)}`,
  fontSize: toRem(12),
  opacity: 0.72,
});
