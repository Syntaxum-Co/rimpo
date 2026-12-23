import { globalStyle, style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';

export const stack = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(16),
  minWidth: 0,
  overflowWrap: 'anywhere',
});

/** In a phone sheet, whose rows and actions already have this margin. */
export const phoneStack = style([stack, { padding: `0 ${toRem(16)} ${toRem(16)}` }]);

export const text = style({ margin: 0, fontSize: toRem(14), lineHeight: toRem(20) });

export const quiet = style({
  margin: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  opacity: 0.75,
});

export const problem = style([text, { color: color.Critical.Main }]);

export const value = style({ display: 'flex', alignItems: 'center', gap: toRem(8), minWidth: 0 });

export const valueText = style({ flexGrow: 1, minWidth: 0 });

export const mono = style({
  margin: 0,
  fontFamily: 'var(--font-mono)',
  fontSize: toRem(13),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
  userSelect: 'text',
});

/** Its icon, not the area around it, lines up with what is above and below. */
export const copy = style({ flexShrink: 0, marginRight: toRem(-8) });
export const copyPhone = style({
  flexShrink: 0,
  width: toRem(48),
  height: toRem(48),
  marginRight: toRem(-12),
});

export const trust = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: toRem(8),
});

/** Under its label a select has the whole line, as the fields next to it do. */
export const wideSelect = style({});
globalStyle(`${wideSelect} > button`, { width: '100%', maxWidth: '100%' });
