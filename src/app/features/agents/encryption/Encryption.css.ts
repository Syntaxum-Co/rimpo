import { style, styleVariants } from '@vanilla-extract/css';
import { color, toRem } from 'folds';

/** On the phone it sits in a full-width section, so it brings its own margins. */
export const phone = style({ padding: `${toRem(8)} ${toRem(16)} ${toRem(12)}` });

export const stack = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(12),
  minWidth: 0,
  overflowWrap: 'anywhere',
});

export const block = style({ display: 'flex', flexDirection: 'column', gap: toRem(6) });

export const title = style({
  margin: 0,
  display: 'flex',
  alignItems: 'center',
  gap: toRem(8),
  fontSize: toRem(15),
  lineHeight: toRem(22),
  fontWeight: 600,
});

export const icon = styleVariants({
  good: { display: 'flex', color: color.Success.Main },
  quiet: { display: 'flex', opacity: 0.75 },
  bad: { display: 'flex', color: color.Critical.Main },
});

export const text = style({ margin: 0, fontSize: toRem(14), lineHeight: toRem(20) });

export const quiet = style({
  margin: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  opacity: 0.75,
});

export const problem = style([text, { color: color.Critical.Main }]);

export const facts = style({
  margin: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(8),
});

export const factName = style({ fontSize: toRem(13), lineHeight: toRem(18), opacity: 0.75 });

export const key = style({
  margin: 0,
  fontFamily: 'var(--font-mono)',
  fontSize: toRem(13),
  lineHeight: toRem(20),
  userSelect: 'text',
});

export const list = style({
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(12),
});

/** A person whose identity changed: something to look at, so it stands apart. */
export const person = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(8),
  padding: toRem(14),
  borderRadius: toRem(12),
  border: `1px solid ${color.Warning.Main}`,
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
});

export const warn = style({ display: 'flex', flexShrink: 0, color: color.Warning.Main });

export const actions = style({ display: 'flex', flexWrap: 'wrap', gap: toRem(8) });

/** Comfortable to tap on the phone. */
export const actionPhone = style({ minHeight: toRem(44), flexGrow: 1 });
