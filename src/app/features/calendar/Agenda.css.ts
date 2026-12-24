import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';
import { phoneRaised } from '../../styles/phoneTokens.css';

const TOUCH = '(pointer: coarse)';
const EDGE = toRem(16);
const muted = `color-mix(in srgb, ${color.Surface.OnContainer} 72%, ${color.Surface.Container})`;

/** Looks like a field, and opens one: where a question starts. */
export const Ask = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(10),
    width: `calc(100% - 2 * ${EDGE})`,
    minHeight: toRem(44),
    margin: `${toRem(16)} ${EDGE} ${toRem(4)}`,
    padding: `0 ${toRem(14)}`,
    borderRadius: toRem(10),
    backgroundColor: color.SurfaceVariant.Container,
    color: muted,
    fontSize: toRem(15),
    lineHeight: toRem(20),
    textAlign: 'left',
    cursor: 'pointer',
    '@media': {
      [TOUCH]: { minHeight: toRem(48), borderRadius: toRem(24), backgroundColor: phoneRaised },
      [MOTION_OK]: { transition: `background-color ${duration.Fast} ${easing.Standard}` },
    },
    selectors: { '&:hover': { backgroundColor: color.SurfaceVariant.ContainerHover } },
  },
]);

export const Events = style({ listStyle: 'none', margin: 0, padding: `0 ${EDGE}` });

export const Event = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'grid',
    gridTemplateColumns: `${toRem(72)} minmax(0, 1fr)`,
    columnGap: toRem(12),
    width: `calc(100% + ${toRem(16)})`,
    margin: `0 ${toRem(-8)}`,
    padding: toRem(8),
    borderRadius: toRem(8),
    color: 'inherit',
    textAlign: 'start',
    cursor: 'pointer',
    '@media': { [TOUCH]: { minHeight: toRem(48) } },
    selectors: { '&:hover': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

export const EventOver = style({ color: muted });

export const Time = style({
  display: 'flex',
  flexDirection: 'column',
  fontSize: toRem(13),
  lineHeight: toRem(22),
  fontVariantNumeric: 'tabular-nums',
  overflowWrap: 'anywhere',
});

export const TimeEnd = style({ color: muted, lineHeight: toRem(18) });

/** The line at its start says how firm the time is: solid, dashed, or none taken. */
export const What = style({
  minWidth: 0,
  paddingLeft: toRem(12),
  borderLeft: `${toRem(3)} solid ${color.Primary.Main}`,
});

export const WhatTentative = style({ borderLeftStyle: 'dashed' });

export const WhatFree = style({
  borderLeftColor: `color-mix(in srgb, ${color.Surface.OnContainer} 28%, ${color.Surface.Container})`,
});

export const Title = style({
  display: 'block',
  fontSize: toRem(15),
  lineHeight: toRem(22),
  fontWeight: config.fontWeight.W500,
  overflowWrap: 'anywhere',
});

export const Facts = style({
  display: 'block',
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: muted,
  overflowWrap: 'anywhere',
});

export const Now = style({ color: color.Primary.Main, fontWeight: config.fontWeight.W600 });

export const Nothing = style({
  margin: 0,
  padding: `${toRem(6)} ${EDGE} ${toRem(8)}`,
  fontSize: toRem(15),
  lineHeight: toRem(22),
  color: muted,
});

/** The button's words, not its edge, line up with the days. */
export const More = style({ padding: `${toRem(12)} ${toRem(4)}` });

/** What an answer is about, under it. */
export const About = style({
  listStyle: 'none',
  margin: `${toRem(4)} 0 0`,
  padding: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: muted,
  overflowWrap: 'anywhere',
});

/** The events that would be sent. It scrolls, so the provider and the button stay in view. */
export const Sent = style([
  About,
  FocusOutline,
  {
    margin: `0 ${EDGE}`,
    padding: `${toRem(10)} ${toRem(12)}`,
    maxHeight: toRem(220),
    overflowY: 'auto',
    borderRadius: toRem(8),
    backgroundColor: color.SurfaceVariant.Container,
    color: color.SurfaceVariant.OnContainer,
  },
]);

export const SentEvent = style({ padding: `${toRem(4)} 0` });

export const SentTitle = style({ display: 'block', color: color.Surface.OnContainer });

export const Question = style({ margin: `${toRem(8)} ${EDGE} ${toRem(12)}` });

export const Quote = style({
  margin: 0,
  padding: `${toRem(4)} ${EDGE} ${toRem(12)}`,
  fontSize: toRem(16),
  lineHeight: toRem(23),
  fontWeight: config.fontWeight.W600,
  overflowWrap: 'anywhere',
});

/** A main action that is a link: the browser has to see a link to open a page. */
export const LinkButton = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  textDecoration: 'none',
});

export const Code = style({
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  fontVariantNumeric: 'tabular-nums',
  selectors: { '&::placeholder': { letterSpacing: 0 } },
});

export const Details = style({ paddingBottom: toRem(12) });
