import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';

export const Card = style({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  gap: toRem(16),
  padding: toRem(16),
  borderRadius: toRem(12),
  border: `1px solid ${color.Surface.ContainerLine}`,
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
});

/** An agent without a picture: its mint initial on petrol, as on the phone. */
export const Mark = style({
  width: '100%',
  height: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '#182C38',
  color: '#79C7BE',
  fontWeight: 600,
});

export const Tag = style({
  flexShrink: 0,
  padding: `0 ${toRem(6)}`,
  borderRadius: toRem(4),
  fontSize: toRem(11),
  lineHeight: toRem(16),
  fontWeight: 600,
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
});

export const Rooms = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: toRem(6),
  marginTop: toRem(6),
});

export const RoomLink = style({
  maxWidth: toRem(200),
  padding: `${toRem(2)} ${toRem(10)}`,
  borderRadius: toRem(12),
  fontSize: toRem(12),
  lineHeight: toRem(20),
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  border: 'none',
  fontFamily: 'inherit',
  cursor: 'pointer',
  backgroundColor: color.Secondary.Container,
  color: color.Secondary.OnContainer,
  selectors: {
    '&:hover': { backgroundColor: color.Secondary.ContainerHover },
    '&:focus-visible': { outline: `2px solid ${color.Other.FocusRing}`, outlineOffset: toRem(1) },
  },
});

export const ActivityRow = style({
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  padding: `${toRem(8)} ${toRem(12)}`,
  border: 'none',
  borderRadius: toRem(8),
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  textAlign: 'start',
  cursor: 'pointer',
  selectors: {
    '&:hover': { backgroundColor: color.Surface.ContainerHover },
    '&:focus-visible': { outline: `2px solid ${color.Other.FocusRing}`, outlineOffset: toRem(-2) },
  },
});

export const Notice = style({
  padding: `${toRem(10)} ${toRem(14)}`,
  borderRadius: toRem(8),
  backgroundColor: color.Warning.Container,
  color: color.Warning.OnContainer,
});
