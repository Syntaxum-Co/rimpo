import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, config, toRem } from 'folds';

const TOUCH = '(pointer: coarse)';
const EDGE = config.space.S400;
const muted = `color-mix(in srgb, ${color.Surface.OnContainer} 72%, ${color.Surface.Container})`;

export const Form = style({
  display: 'flex',
  flexDirection: 'column',
  gap: config.space.S300,
  minHeight: 0,
  padding: `${config.space.S200} ${EDGE} ${config.space.S400}`,
});

/** The task's words. It grows with them; there is no handle to drag. */
export const Title = style({
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  maxHeight: '30vh',
  padding: `${toRem(11)} ${toRem(12)}`,
  borderRadius: toRem(8),
  border: `${toRem(1.5)} solid color-mix(in srgb, ${color.Surface.OnContainer} 50%, ${
    color.Surface.Container
  })`,
  outline: 'none',
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  fontSize: toRem(16),
  lineHeight: toRem(23),
  resize: 'none',
  selectors: {
    '&:focus': {
      borderColor: color.Primary.Main,
      boxShadow: `inset 0 0 0 ${toRem(0.5)} ${color.Primary.Main}`,
    },
    '&::placeholder': { color: muted, opacity: 1 },
  },
  '@media': { [TOUCH]: { padding: `${toRem(15)} ${toRem(16)}`, borderRadius: toRem(14) } },
});

/** The task being changed, whose words stay as they are. */
export const Fixed = style({
  margin: 0,
  fontSize: toRem(16),
  lineHeight: toRem(23),
  overflowWrap: 'anywhere',
});

/** Rows reach both edges; what is in them stays on the edge of the title and the button. */
export const Rows = style({ margin: `0 calc(-1 * ${EDGE})`, minHeight: 0 });

export const List = style([Rows, { overflowY: 'auto', maxHeight: `min(${toRem(400)}, 50vh)` }]);

export const Row = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    gap: toRem(12),
    width: '100%',
    minHeight: toRem(56),
    padding: `${toRem(6)} ${EDGE}`,
    color: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
    selectors: { '&:hover': { backgroundColor: color.Surface.ContainerHover } },
  },
]);

/** As wide as a person's picture, so that the words of all rows start in one line. */
export const RowIcon = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  width: toRem(36),
  height: toRem(36),
});

export const RowText = style({
  flexGrow: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
});

export const RowName = style({
  fontSize: toRem(15),
  lineHeight: toRem(20),
  overflowWrap: 'anywhere',
});

export const RowNote = style({ fontSize: toRem(13), lineHeight: toRem(18), color: muted });

export const Chevron = style({ display: 'flex', flexShrink: 0, color: muted });

/** The browser's own date field, at the end of its row. */
export const DateField = style({
  flexShrink: 0,
  minHeight: toRem(36),
  padding: `0 ${toRem(4)}`,
  border: 'none',
  borderRadius: toRem(8),
  background: 'none',
  color: 'inherit',
  font: 'inherit',
  fontSize: toRem(15),
  selectors: {
    '&:focus-visible': {
      outline: `${config.borderWidth.B600} solid ${color.Other.FocusRing}`,
    },
  },
  '@media': { [TOUCH]: { minHeight: toRem(48) } },
});
