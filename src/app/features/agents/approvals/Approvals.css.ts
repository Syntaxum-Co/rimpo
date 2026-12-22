import { style } from '@vanilla-extract/css';
import { color, toRem } from 'folds';

export const section = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(12),
});

/** On the phone the section sits in a full-width list, so it brings its own margins. */
export const sectionPhone = style({ padding: `${toRem(8)} ${toRem(16)} ${toRem(16)}` });

export const heading = style({
  margin: 0,
  fontSize: toRem(16),
  lineHeight: toRem(24),
  fontWeight: 600,
});

export const list = style({
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(12),
});

export const card = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(10),
  padding: toRem(16),
  borderRadius: toRem(12),
  border: `1px solid ${color.Surface.ContainerLine}`,
  backgroundColor: color.Surface.Container,
  color: color.Surface.OnContainer,
  overflowWrap: 'anywhere',
});

export const ask = style({ margin: 0, fontSize: toRem(15), lineHeight: toRem(22) });

export const facts = style({
  margin: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  opacity: 0.75,
});

export const parameters = style({
  margin: 0,
  padding: `${toRem(10)} ${toRem(12)}`,
  borderRadius: toRem(8),
  maxHeight: toRem(200),
  overflowY: 'auto',
  backgroundColor: color.SurfaceVariant.Container,
  color: color.SurfaceVariant.OnContainer,
  fontSize: toRem(13),
  lineHeight: toRem(19),
});

export const parameter = style({ display: 'flex', flexWrap: 'wrap', columnGap: toRem(8) });

export const parameterName = style({ opacity: 0.75 });

export const parameterValue = style({
  margin: 0,
  minWidth: 0,
  whiteSpace: 'pre-wrap',
  fontFamily: 'var(--font-mono)',
});

export const actions = style({ display: 'flex', flexWrap: 'wrap', gap: toRem(8) });

/** Comfortable to tap on the phone. */
export const actionPhone = style({ minHeight: toRem(44), flexGrow: 1 });

export const problem = style({
  margin: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: color.Critical.Main,
});

export const quiet = style({
  margin: 0,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  opacity: 0.75,
});

export const audit = style({
  margin: 0,
  padding: 0,
  listStyle: 'none',
});

export const auditRow = style({
  display: 'flex',
  alignItems: 'baseline',
  gap: toRem(12),
  padding: `${toRem(8)} 0`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
  selectors: { '& + &': { borderTop: `1px solid ${color.Surface.ContainerLine}` } },
});

export const auditText = style({ flexGrow: 1, minWidth: 0 });

export const auditWhen = style({ flexShrink: 0, fontSize: toRem(12), opacity: 0.75 });

export const failed = style({ color: color.Critical.Main });

export const approved = style({ color: color.Success.Main });

/** In a conversation the card is a message: no wider than the others. */
export const inRoom = style({ maxWidth: toRem(520), minWidth: 0 });

export const notice = style({
  flexDirection: 'row',
  alignItems: 'flex-start',
  padding: `${toRem(10)} ${toRem(14)}`,
});

export const noticeIcon = style({ flexShrink: 0, marginTop: toRem(3) });
