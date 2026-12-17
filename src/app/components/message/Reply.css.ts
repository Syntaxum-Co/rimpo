import { style } from '@vanilla-extract/css';
import { config, toRem } from 'folds';

export const ReplyBend = style({
  flexShrink: 0,
});

export const ThreadIndicator = style({
  opacity: config.opacity.P300,

  selectors: {
    'button&': {
      cursor: 'pointer',
    },
    ':hover&': {
      opacity: config.opacity.P500,
    },
  },
});

export const Reply = style({
  marginBottom: toRem(1),
  minWidth: 0,
  maxWidth: '100%',
  minHeight: config.lineHeight.T300,
  selectors: {
    'button&': {
      cursor: 'pointer',
    },
  },
});

/** The row holding the thread indicator and the reply: never wider than its message. */
export const ReplyRow = style({
  minWidth: 0,
  maxWidth: '100%',
});

export const ReplyContent = style({
  // A flex item is as wide as its content by default: without this, a long unbroken body
  // (a raw Matrix ID, a URL) widens the whole timeline instead of being truncated.
  minWidth: 0,
  overflow: 'hidden',
  opacity: config.opacity.P300,

  selectors: {
    [`${Reply}:hover &`]: {
      opacity: config.opacity.P500,
    },
  },
});
