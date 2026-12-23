import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { FadeIn } from '../../../styles/Motion.css';

const TOUCH = '(pointer: coarse)';
const EDGE = config.space.S400;
const muted = `color-mix(in srgb, ${color.Surface.OnContainer} 72%, ${color.Surface.Container})`;
/** Where the words of a row start, past its picture. */
const TEXT_EDGE = `calc(${EDGE} + ${toRem(36)} + ${toRem(12)})`;

/** A dialog scrolls what it holds; a sheet does it by itself. */
export const DialogBody = style({ overflowY: 'auto', maxHeight: `min(${toRem(640)}, 76vh)` });

export const Rows = style({ paddingTop: config.space.S100 });

/** A row that only says something: the same as one to tap, without the tap. */
export const Fact = style({
  display: 'flex',
  alignItems: 'center',
  gap: toRem(12),
  minHeight: toRem(56),
  boxSizing: 'border-box',
  padding: `${toRem(6)} ${EDGE}`,
});

export const FactNote = style({
  margin: 0,
  padding: `0 ${EDGE} ${toRem(8)} ${TEXT_EDGE}`,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: color.Warning.Main,
  overflowWrap: 'anywhere',
});

export const Words = style({
  margin: 0,
  padding: `${toRem(8)} ${EDGE} 0`,
  fontSize: toRem(14),
  lineHeight: toRem(20),
  color: muted,
  overflowWrap: 'anywhere',
});

export const Points = style([
  FadeIn,
  { listStyle: 'none', margin: 0, padding: `${toRem(4)} ${EDGE} 0` },
]);

export const Point = style({
  paddingBottom: toRem(14),
  '@media': { [TOUCH]: { paddingBottom: toRem(8) } },
});

export const PointText = style({
  margin: 0,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  overflowWrap: 'anywhere',
});

export const Sources = style({ display: 'flex', flexWrap: 'wrap', columnGap: toRem(14) });

export const Source = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'inline-flex',
    alignItems: 'center',
    maxWidth: '100%',
    minHeight: toRem(26),
    borderRadius: toRem(4),
    color: color.Primary.Main,
    fontSize: toRem(13),
    lineHeight: toRem(18),
    fontWeight: config.fontWeight.W500,
    fontVariantNumeric: 'tabular-nums',
    textAlign: 'left',
    overflowWrap: 'anywhere',
    cursor: 'pointer',
    '@media': { [TOUCH]: { minHeight: toRem(48), minWidth: toRem(48) } },
    selectors: { '&:hover': { textDecoration: 'underline' } },
  },
]);

/** Stays in reach while a long answer scrolls under it. */
export const Footer = style({
  position: 'sticky',
  bottom: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(12),
  padding: `${toRem(12)} ${EDGE} ${config.space.S400}`,
  backgroundColor: color.Surface.Container,
  '@media': { [TOUCH]: { paddingBottom: toRem(8) } },
});

export const FooterNote = style({
  margin: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: muted,
  overflowWrap: 'anywhere',
});

/** An action that isn't the reason to be here. */
export const Quiet = style([
  DefaultReset,
  FocusOutline,
  {
    alignSelf: 'flex-start',
    minHeight: toRem(32),
    borderRadius: toRem(4),
    color: color.Primary.Main,
    fontSize: toRem(14),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W600,
    textAlign: 'left',
    cursor: 'pointer',
    '@media': { [TOUCH]: { minHeight: toRem(48) } },
  },
]);

export const Drafts = style([FadeIn, { listStyle: 'none', margin: 0, padding: 0 }]);

export const Draft = style({ display: 'flex', alignItems: 'flex-start' });

export const DraftChoice = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'flex-start',
    flexGrow: 1,
    minWidth: 0,
    gap: toRem(12),
    minHeight: toRem(56),
    padding: `${toRem(10)} 0 ${toRem(10)} ${EDGE}`,
    color: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
  },
]);

/** The mark sits on the first line of the title. */
export const DraftMark = style({ display: 'flex', paddingTop: toRem(1) });

export const DraftText = style({
  display: 'flex',
  flexDirection: 'column',
  flexGrow: 1,
  minWidth: 0,
  overflowWrap: 'anywhere',
});

export const DraftTitle = style({ fontSize: toRem(15), lineHeight: toRem(22) });

export const DraftFacts = style({ fontSize: toRem(13), lineHeight: toRem(18), color: muted });

export const DraftMissing = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: color.Warning.Main,
});

/** What was said, as a quote. */
export const Passage = style({
  paddingTop: toRem(4),
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontStyle: 'italic',
  color: muted,
  display: '-webkit-box',
  WebkitLineClamp: 3,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
});

/** All of it, above the task being changed. */
export const FullPassage = style([
  Words,
  { paddingTop: toRem(4), paddingBottom: toRem(12), fontStyle: 'italic' },
]);

export const Edit = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: toRem(36),
    height: toRem(36),
    margin: `${toRem(4)} ${toRem(8)} 0 ${toRem(4)}`,
    borderRadius: toRem(8),
    color: muted,
    cursor: 'pointer',
    '@media': { [TOUCH]: { width: toRem(48), height: toRem(48), margin: 0 } },
    selectors: { '&:hover': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

export const CalendarStep = style({ padding: `${toRem(8)} ${EDGE} ${EDGE}` });

/** Under the line where the unread messages start. */
export const Offer = style({ display: 'flex', justifyContent: 'center' });

export const OfferButton = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'inline-flex',
    alignItems: 'center',
    gap: toRem(6),
    maxWidth: `calc(100% - 2 * ${EDGE})`,
    minHeight: toRem(32),
    padding: `0 ${toRem(10)}`,
    borderRadius: toRem(8),
    color: color.Primary.Main,
    fontSize: toRem(14),
    lineHeight: toRem(20),
    fontWeight: config.fontWeight.W500,
    cursor: 'pointer',
    '@media': { [TOUCH]: { minHeight: toRem(48) } },
    selectors: { '&:hover': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

/** The rows of an agent's sheet or dialog that start a reading. */
export const Choices = style({ display: 'flex', flexDirection: 'column' });
