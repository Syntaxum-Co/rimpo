import { globalStyle, style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { rimpoAccent } from '../../../../colors.css';

export const WelcomeContent = style({
  width: '100%',
  maxWidth: toRem(720),
  margin: '0 auto',
  padding: `${toRem(40)} ${toRem(24)} ${toRem(32)}`,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(28),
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

/** Rows line up with the titles above them; their hover reaches a little further out. */
export const StartList = style({
  listStyle: 'none',
  margin: `0 ${toRem(-10)}`,
  padding: 0,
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

export const SectionTitle = style({
  margin: `0 0 ${toRem(8)}`,
  fontSize: toRem(15),
  lineHeight: toRem(20),
  fontWeight: config.fontWeight.W600,
});

export const Quiet = style({
  margin: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  opacity: 0.72,
});

/** Invites wait for an answer, so theirs is the one coral mark of the page. */
export const InviteIcon = style({
  width: toRem(32),
  height: toRem(32),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: toRem(8),
  backgroundColor: rimpoAccent.Main,
  color: rimpoAccent.OnMain,
});

export const TextLink = style({
  display: 'inline-block',
  marginTop: toRem(4),
  fontSize: toRem(13),
  fontWeight: config.fontWeight.W600,
  color: color.Primary.Main,
  borderRadius: toRem(4),
  selectors: {
    '&:focus-visible': { outline: `2px solid ${color.Other.FocusRing}`, outlineOffset: toRem(2) },
  },
});
