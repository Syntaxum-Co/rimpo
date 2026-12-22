import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { phoneMuted } from '../chrome/chrome.css';

export const head = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(16),
  padding: `0 ${toRem(16)} ${toRem(12)}`,
});

export const headText = style({
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(2),
});

export const userId = style({
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
  overflowWrap: 'anywhere',
  userSelect: 'text',
});

export const status = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: color.Primary.Main,
});

/** Membership news about this person (banned, invited), in the warning color. */
export const note = style({
  margin: 0,
  padding: `0 ${toRem(16)} ${toRem(12)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: color.Warning.Main,
});
