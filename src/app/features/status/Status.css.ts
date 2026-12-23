import { style } from '@vanilla-extract/css';
import { DefaultReset, FocusOutline, color, toRem } from 'folds';

const TOUCH = '(pointer: coarse)';

export const Emoji = style({
  flexShrink: 0,
  marginLeft: toRem(5),
  // An emoji fills its line, so at the size of the name it would look larger than it.
  fontSize: '0.8em',
  fontWeight: 400,
  fontStyle: 'normal',
  whiteSpace: 'nowrap',
});

export const Line = style({ fontSize: toRem(14), lineHeight: toRem(20), overflowWrap: 'anywhere' });

/** The emoji is a button joined to the field of the words. */
export const Field = style({ display: 'flex', alignItems: 'stretch', gap: toRem(8) });

export const Pick = style([
  DefaultReset,
  FocusOutline,
  {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: toRem(48),
    minHeight: toRem(48),
    borderRadius: toRem(10),
    backgroundColor: color.SurfaceVariant.Container,
    color: color.SurfaceVariant.OnContainer,
    fontSize: toRem(18),
    lineHeight: 1,
    cursor: 'pointer',
    '@media': { [TOUCH]: { minHeight: toRem(48), borderRadius: toRem(14) } },
    selectors: {
      '&:hover': { backgroundColor: color.SurfaceVariant.ContainerHover },
      '&[aria-pressed="true"]': { backgroundColor: color.Primary.Container },
    },
  },
]);

export const Emojis = style({
  display: 'grid',
  gridTemplateColumns: `repeat(auto-fill, minmax(${toRem(44)}, 1fr))`,
  gap: toRem(6),
  '@media': { [TOUCH]: { gridTemplateColumns: `repeat(auto-fill, minmax(${toRem(48)}, 1fr))` } },
});

/** In a row, an emoji takes the place of an icon. */
export const RowEmoji = style({ fontSize: toRem(17), lineHeight: 1 });

export const Note = style({
  margin: 0,
  fontSize: toRem(13),
  lineHeight: toRem(18),
  color: `color-mix(in srgb, ${color.Surface.OnContainer} 72%, ${color.Surface.Container})`,
});
