import { keyframes, style, styleVariants } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { phoneMuted, phoneRaised } from '../../../../styles/phoneTokens.css';

/*
 * Empty, failed and loading states shared by the phone lists (Activity, Search), and the
 * flat mint text action they use.
 */

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(-2),
} as const;

/** A flat mint text action with a 48 dp touch target ("Try again", "Clear"), in its parent's size. */
export const textButton = style({
  flexShrink: 0,
  minWidth: toRem(48),
  minHeight: toRem(48),
  padding: `0 ${toRem(12)}`,
  border: 'none',
  borderRadius: toRem(10),
  background: 'none',
  color: color.Primary.Main,
  font: 'inherit',
  fontWeight: 600,
  cursor: 'default',
  selectors: {
    '&:focus-visible': focusRing,
    '&[aria-disabled="true"]': { opacity: 0.6 },
  },
});

export const empty = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(6),
  padding: `${toRem(56)} ${toRem(32)} ${toRem(24)}`,
  textAlign: 'center',
});

export const emptyIcon = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(56),
  height: toRem(56),
  marginBottom: toRem(10),
  borderRadius: toRem(16),
  backgroundColor: phoneRaised,
  color: color.Primary.Main,
});

export const emptyTitle = style({
  margin: 0,
  maxWidth: '100%',
  fontSize: toRem(16),
  lineHeight: toRem(22),
  fontWeight: 600,
  overflowWrap: 'anywhere',
});

export const emptyText = style({
  maxWidth: toRem(280),
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

/** An inline note on the raised surface, with an optional action at its end. */
export const notice = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  margin: `${toRem(8)} ${toRem(16)}`,
  padding: `${toRem(4)} ${toRem(4)} ${toRem(4)} ${toRem(14)}`,
  borderRadius: toRem(12),
  backgroundColor: phoneRaised,
  fontSize: toRem(13.5),
  lineHeight: toRem(19),
});

export const noticeText = style({ flexGrow: 1, minWidth: 0, padding: `${toRem(4)} 0` });

/* Loading: rows in the v2 shape, softly pulsing */

const pulse = keyframes({
  '0%': { opacity: 1 },
  '50%': { opacity: 0.55 },
  '100%': { opacity: 1 },
});

export const skeletonRow = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(14),
  height: toRem(72),
  padding: `0 ${toRem(16)}`,
  animation: `${pulse} 1.4s ease-in-out infinite`,
  '@media': { '(prefers-reduced-motion: reduce)': { animation: 'none' } },
});

const skeletonAvatarBase = style({
  flexShrink: 0,
  backgroundColor: phoneRaised,
});

/** Room rows: a 48 dp rounded square. People rows: a 36 dp circle. */
export const skeletonAvatar = styleVariants({
  room: [skeletonAvatarBase, { width: toRem(48), height: toRem(48), borderRadius: toRem(14) }],
  person: [skeletonAvatarBase, { width: toRem(36), height: toRem(36), borderRadius: '50%' }],
});

export const skeletonText = style({
  flexGrow: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(8),
});

export const skeletonLine = style({
  width: '62%',
  height: toRem(12),
  borderRadius: toRem(6),
  backgroundColor: phoneRaised,
});

export const skeletonLineLong = style([skeletonLine, { width: '84%' }]);
