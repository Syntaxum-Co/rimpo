import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { phoneMuted } from '../chrome/chrome.css';

/*
 * Native create and join screens: a form, then one full-width primary action under it.
 */

const focusRing = {
  outline: `${toRem(2)} solid ${color.Other.FocusRing}`,
  outlineOffset: toRem(2),
} as const;

/** The screen's primary action, under the form: 52 dp, mint. */
export const primaryAction = style({
  border: 'none',
  font: 'inherit',
  cursor: 'default',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100%',
  minHeight: toRem(52),
  padding: `0 ${toRem(24)}`,
  borderRadius: toRem(26),
  backgroundColor: color.Primary.Main,
  color: color.Primary.OnMain,
  fontSize: toRem(16),
  fontWeight: 650,
  selectors: {
    '&:focus-visible': focusRing,
    '&[aria-disabled="true"]': { opacity: 0.6 },
  },
});

export const actions = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(12),
  padding: `${toRem(16)} ${toRem(16)} ${toRem(8)}`,
});

/** A plain-language failure above the action. */
export const failure = style({
  margin: 0,
  color: color.Critical.Main,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});

/* Join preview: the room's face, centered, with the action under it */

export const preview = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: toRem(8),
  padding: `${toRem(32)} ${toRem(24)} ${toRem(8)}`,
  textAlign: 'center',
});

export const previewName = style({
  margin: `${toRem(8)} 0 0`,
  fontSize: toRem(22),
  lineHeight: toRem(28),
  fontWeight: 650,
  overflowWrap: 'anywhere',
});

export const previewMeta = style({
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
  overflowWrap: 'anywhere',
});

export const previewTopic = style({
  margin: 0,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-wrap',
});
