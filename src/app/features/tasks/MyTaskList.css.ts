import { style } from '@vanilla-extract/css';
import { DefaultReset, color, config, toRem } from 'folds';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';

const muted = `color-mix(in srgb, ${color.Surface.OnContainer} 72%, ${color.Surface.Container})`;
const EDGE = toRem(16);

export const List = style({
  maxWidth: toRem(760),
  marginInline: 'auto',
  paddingBottom: `calc(${toRem(24)} + var(--phone-bottom, 0px))`,
});

export const GroupTitle = style({
  margin: 0,
  padding: `${toRem(20)} ${EDGE} ${toRem(4)}`,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  fontWeight: config.fontWeight.W600,
  color: color.Primary.Main,
});

export const GroupLate = style({ color: color.Critical.Main });

export const Items = style({ listStyle: 'none', margin: 0, padding: 0 });

/** The circle is drawn on the edge of the group's title; its target reaches past it. */
export const Item = style({
  display: 'flex',
  alignItems: 'flex-start',
  paddingLeft: toRem(11),
  '@media': { '(pointer: coarse)': { paddingLeft: toRem(3) } },
});

export const Row = style([
  DefaultReset,
  {
    display: 'flex',
    flexDirection: 'column',
    flexGrow: 1,
    minWidth: 0,
    margin: `0 ${toRem(8)} 0 0`,
    padding: `${toRem(5)} ${toRem(8)} ${toRem(9)}`,
    borderRadius: toRem(8),
    color: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
    '@media': {
      '(pointer: coarse)': {
        minHeight: toRem(48),
        padding: `${toRem(12)} ${toRem(8)} ${toRem(12)} ${toRem(4)}`,
      },
      [MOTION_OK]: { transition: `background-color ${duration.Fast} ${easing.Standard}` },
    },
    selectors: {
      '&:hover': { backgroundColor: color.Surface.ContainerHover },
      '&:active': { backgroundColor: color.Surface.ContainerActive },
      '&:focus-visible': {
        outline: `${config.borderWidth.B600} solid ${color.Other.FocusRing}`,
        outlineOffset: toRem(-2),
      },
    },
  },
]);

export const Title = style({
  fontSize: toRem(15),
  lineHeight: toRem(22),
  fontWeight: 500,
  display: '-webkit-box',
  WebkitLineClamp: 3,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  overflowWrap: 'anywhere',
});

export const TitleDone = style({ color: muted, textDecoration: 'line-through' });

export const Facts = style({
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: muted,
  overflowWrap: 'anywhere',
});

export const Failed = style({
  margin: 0,
  padding: `${toRem(8)} ${EDGE}`,
  color: color.Critical.Main,
  fontSize: toRem(14),
  lineHeight: toRem(20),
});
