import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';
import { phoneMuted } from '../chrome/chrome.css';

/** What was shared: up to three rows, then it scrolls, so the conversations stay on screen. */
export const content = style({
  maxHeight: toRem(168),
  overflowY: 'auto',
  overscrollBehavior: 'contain',
});

export const kind = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: toRem(40),
  height: toRem(40),
  borderRadius: toRem(10),
  backgroundColor: color.Primary.Container,
  color: color.Primary.OnContainer,
});

export const kindOut = style({
  backgroundColor: color.Critical.Container,
  color: color.Critical.OnContainer,
});

export const text = style({
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-line',
  fontSize: toRem(15),
  lineHeight: toRem(20),
  fontWeight: 400,
});

/** Wraps: a reason is never cut, and some languages need two lines. */
export const problem = style({
  display: 'block',
  whiteSpace: 'normal',
  textWrap: 'balance',
  color: color.Critical.Main,
});

export const failed = style([
  problem,
  { margin: 0, padding: `${toRem(8)} ${toRem(16)} 0`, fontSize: toRem(14), lineHeight: toRem(20) },
]);

export const heading = style({
  margin: 0,
  padding: `${toRem(16)} ${toRem(16)} 0`,
  fontSize: toRem(15),
  lineHeight: toRem(20),
  fontWeight: 600,
});

export const hint = style({
  margin: 0,
  padding: `${toRem(2)} ${toRem(16)} ${toRem(12)}`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: phoneMuted,
});

export const search = style({ margin: `0 ${toRem(16)} ${toRem(8)}` });

/** Keeps its height while searching, so the field does not move under the finger. */
export const rooms = style({
  height: `min(${toRem(336)}, 40vh)`,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
});

export const none = style({
  margin: 0,
  padding: toRem(24),
  textAlign: 'center',
  color: phoneMuted,
});
