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

export const lobbyList = style({
  listStyle: 'none',
  margin: 0,
  padding: 0,
});

/** A child of the space: its row, and Join or Open beside it. */
export const lobbyItem = style({
  display: 'flex',
  alignItems: 'center',
  paddingRight: toRem(12),
});

export const lobbyRow = style({
  flexGrow: 1,
  minWidth: 0,
});
