import { style } from '@vanilla-extract/css';
import { toRem } from 'folds';
import { phoneMuted } from '../chrome/chrome.css';

/** The lobby's header: the space's picture, member count and topic. */
export const lobbyHeader = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(6),
  padding: `${toRem(20)} ${toRem(24)} ${toRem(12)}`,
  textAlign: 'center',
});

export const lobbyMeta = style({
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const lobbyTopic = style({
  margin: 0,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-wrap',
});
