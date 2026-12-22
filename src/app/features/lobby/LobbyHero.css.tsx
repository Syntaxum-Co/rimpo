import { style } from '@vanilla-extract/css';
import { toRem } from 'folds';

export const LobbyHeroTopic = style({
  display: '-webkit-box',
  WebkitLineClamp: 3,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  wordBreak: 'break-word',
  maxWidth: toRem(560),
  cursor: 'pointer',

  ':hover': {
    textDecoration: 'underline',
  },
});
