import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';
import { rimpoAccent } from '../../../../colors.css';

export const ThreadSummary = style({
  marginTop: config.space.S200,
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
