import { style } from '@vanilla-extract/css';
import { color, config, toRem } from 'folds';

export const ThreadListItem = style({
  width: '100%',
  padding: config.space.S300,
  borderRadius: toRem(6),
  textAlign: 'left',
  cursor: 'pointer',
  selectors: {
    '&:hover, &:focus-visible': {
      backgroundColor: color.Surface.ContainerHover,
    },
  },
});

export const ThreadListExcerpt = style({
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  wordBreak: 'break-word',
});

export const ThreadListMeta = style({
  fontVariantNumeric: 'tabular-nums',
});
