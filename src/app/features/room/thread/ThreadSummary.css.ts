import { globalStyle, style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { rimpoAccent } from '../../../../colors.css';

export const ThreadSummary = style({
  marginTop: config.space.S200,
  // Its avatars line up with the message text; the hover surface reaches past them.
  marginLeft: `calc(${config.space.S200} * -1)`,
  padding: `${config.space.S100} ${config.space.S200}`,
  borderRadius: toRem(6),
  cursor: 'pointer',
  maxWidth: '100%',
  selectors: {
    '&:hover, &:focus-visible': {
      backgroundColor: color.SurfaceVariant.ContainerHover,
    },
  },
});

export const ThreadSummaryAvatars = style({
  display: 'flex',
  flexShrink: 0,
});

export const ThreadSummaryAvatar = style({
  width: toRem(20),
  height: toRem(20),
  borderRadius: '50%',
  overflow: 'hidden',
  boxShadow: `0 0 0 ${toRem(2)} ${color.Surface.Container}`,
  selectors: {
    '& + &': {
      marginLeft: toRem(-6),
    },
  },
});

export const ThreadSummaryCount = style({
  color: color.Primary.Main,
  fontWeight: config.fontWeight.W600,
  fontVariantNumeric: 'tabular-nums',
  flexShrink: 0,
});

export const ThreadUnreadDot = style({
  width: toRem(8),
  height: toRem(8),
  borderRadius: '50%',
  flexShrink: 0,
  backgroundColor: rimpoAccent.Main,
});

/* Phones: one line under the root, with a 48 dp touch target around it. */

export const PhoneThreadSummary = style({
  display: 'inline-flex',
  alignItems: 'center',
  alignSelf: 'flex-start',
  gap: toRem(8),
  maxWidth: '100%',
  minHeight: toRem(48),
  // The target reaches past the line it draws, so the row keeps its rhythm.
  margin: `${toRem(-8)} 0 ${toRem(-10)} ${toRem(-8)}`,
  padding: `0 ${toRem(8)}`,
  border: 'none',
  borderRadius: toRem(12),
  background: 'none',
  color: color.Primary.Main,
  font: 'inherit',
  cursor: 'default',
  WebkitTapHighlightColor: 'transparent',
  selectors: {
    '&:active': { backgroundColor: color.SurfaceVariant.ContainerHover },
    '&:focus-visible': {
      outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
      outlineOffset: toRem(-2),
    },
  },
});

export const PhoneThreadFaces = style({
  display: 'flex',
  flexShrink: 0,
});

export const PhoneThreadFace = style({
  position: 'relative',
  display: 'flex',
  width: toRem(20),
  height: toRem(20),
  borderRadius: '50%',
  overflow: 'hidden',
  // A ring in the room screen's color separates the stacked faces.
  boxShadow: `0 0 0 ${toRem(2)} ${color.Surface.Container}`,
  selectors: {
    '& + &': {
      marginLeft: toRem(-4),
    },
  },
});

globalStyle(`${PhoneThreadFace} > *`, {
  width: '100%',
  height: '100%',
  borderRadius: 'inherit',
});

export const PhoneThreadInitial = style({
  fontSize: toRem(10),
  fontWeight: 700,
  lineHeight: 1,
});

export const PhoneThreadCount = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
});
