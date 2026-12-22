import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';
import { MOTION_OK, duration, easing } from '../../../styles/Motion.css';

export const Count = style({
  fontSize: toRem(14),
  lineHeight: toRem(20),
  fontVariantNumeric: 'tabular-nums',
  opacity: config.opacity.P300,
});

export const List = style({
  maxWidth: toRem(760),
  marginInline: 'auto',
  padding: `${config.space.S400} ${config.space.S400} ${config.space.S700}`,
});

export const Item = style({
  position: 'relative',
  selectors: {
    '& + &': { borderTop: `${config.borderWidth.B300} solid ${color.Surface.ContainerLine}` },
  },
});

export const Row = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'flex-start',
    gap: config.space.S300,
    width: '100%',
    padding: `${toRem(14)} ${toRem(52)} ${toRem(14)} ${toRem(12)}`,
    borderRadius: toRem(12),
    color: 'inherit',
    textAlign: 'left',
    '@media': {
      [MOTION_OK]: { transition: `background-color ${duration.Fast} ${easing.Standard}` },
    },
    selectors: {
      'button&:not(:disabled)': { cursor: 'pointer' },
      'button&:hover:not(:disabled)': { backgroundColor: color.Surface.ContainerHover },
      'button&:active:not(:disabled)': { backgroundColor: color.Surface.ContainerActive },
    },
  },
]);

export const RowContent = style({
  display: 'flex',
  flexDirection: 'column',
  gap: toRem(2),
  minWidth: 0,
  flexGrow: 1,
});

export const RowContext = style({
  fontSize: toRem(12),
  lineHeight: toRem(16),
  opacity: config.opacity.P300,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const RowHead = style({ display: 'flex', alignItems: 'baseline', gap: config.space.S200 });

export const RowSender = style({
  fontSize: toRem(15),
  lineHeight: toRem(20),
  fontWeight: config.fontWeight.W600,
});

export const RowText = style({
  fontSize: toRem(15),
  lineHeight: toRem(22),
  display: '-webkit-box',
  WebkitLineClamp: 3,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  overflowWrap: 'anywhere',
});

export const Remove = style({
  position: 'absolute',
  top: toRem(12),
  right: toRem(10),
});

export const Failed = style({ color: color.Critical.Main, padding: config.space.S300 });

export const Empty = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S100,
  padding: `${config.space.S700} ${toRem(12)}`,
});
