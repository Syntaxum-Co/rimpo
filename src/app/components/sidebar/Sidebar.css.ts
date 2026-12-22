import { createVar, globalStyle, keyframes, style } from '@vanilla-extract/css';
import { recipe, RecipeVariants } from '@vanilla-extract/recipes';
import { color, config, DefaultReset, Disabled, FocusOutline, toRem } from 'folds';
import { duration, easing, MOTION_OK } from '../../styles/Motion.css';
import { ContainerColor } from '../../styles/ContainerColor.css';

export const Sidebar = style([
  DefaultReset,
  {
    width: toRem(72),
    backgroundColor: color.Background.Container,
    display: 'flex',
    flexDirection: 'column',
    color: color.Background.OnContainer,
  },
]);

export const SidebarStack = style([
  DefaultReset,
  {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    gap: config.space.S200,
    padding: `${config.space.S200} 0`,
  },
]);

const DropLineDist = createVar();
export const DropTarget = style({
  vars: {
    [DropLineDist]: toRem(-8),
  },

  selectors: {
    '&[data-inside-folder=true]': {
      vars: {
        [DropLineDist]: toRem(-6),
      },
    },
    '&[data-drop-child=true]': {
      outline: `${config.borderWidth.B700} solid ${color.Success.Main}`,
      borderRadius: config.radii.R400,
    },
    '&[data-drop-above=true]::after, &[data-drop-below=true]::after': {
      content: '',
      display: 'block',
      position: 'absolute',
      left: toRem(0),
      width: '100%',
      height: config.borderWidth.B700,
      backgroundColor: color.Success.Main,
    },
    '&[data-drop-above=true]::after': {
      top: DropLineDist,
    },
    '&[data-drop-below=true]::after': {
      bottom: DropLineDist,
    },
  },
});

// Marks the active item so the icon button inside it can take the active background.
const SidebarItemActive = style({});

export const SidebarItem = recipe({
  base: [
    DefaultReset,
    {
      minWidth: toRem(42),
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',

      selectors: {
        '&::before': {
          content: '',
          display: 'none',
          position: 'absolute',
          // A ring around the open space, a gap away from its picture.
          top: '50%',
          left: '50%',
          width: toRem(48),
          height: toRem(48),
          margin: `${toRem(-24)} 0 0 ${toRem(-24)}`,
          borderRadius: toRem(11),
          border: `${toRem(2)} solid ${color.Primary.Main}`,
          pointerEvents: 'none',
        },
      },
    },
    Disabled,
    DropTarget,
  ],
  variants: {
    active: {
      true: [
        SidebarItemActive,
        {
          selectors: {
            '&::before': {
              display: 'block',
            },
          },
        },
      ],
    },
  },
});
export type SidebarItemVariants = RecipeVariants<typeof SidebarItem>;

// Sits on the top-right corner of what it counts, with a ring of the rail's color around it.
export const SidebarItemBadge = recipe({
  base: [
    DefaultReset,
    {
      pointerEvents: 'none',
      position: 'absolute',
      zIndex: 1,
      display: 'flex',
      lineHeight: 0,
      borderRadius: toRem(999),
      boxShadow: `0 0 0 ${toRem(2)} ${color.Background.Container}`,
    },
  ],
  variants: {
    hasCount: {
      true: {
        top: toRem(-5),
        right: toRem(-5),
      },
      false: {
        top: toRem(-2),
        right: toRem(-2),
      },
    },
  },
  defaultVariants: {
    hasCount: false,
  },
});
export type SidebarItemBadgeVariants = RecipeVariants<typeof SidebarItemBadge>;

export const SidebarAvatar = recipe({
  base: [
    {
      selectors: {
        'button&': {
          cursor: 'pointer',
        },
      },
    },
  ],
  variants: {
    size: {
      '200': {
        width: toRem(16),
        height: toRem(16),
        fontSize: toRem(10),
        lineHeight: config.lineHeight.T200,
        letterSpacing: config.letterSpacing.T200,
      },
      '300': {
        width: toRem(34),
        height: toRem(34),
      },
      '400': {
        width: toRem(42),
        height: toRem(42),
      },
    },
    // Icon buttons: no outline, no background at rest, hover and active fills only.
    outlined: {
      true: {
        backgroundColor: 'transparent',
        color: color.Background.OnContainer,
        borderRadius: toRem(8),
        selectors: {
          'button&:hover': {
            backgroundColor: color.Background.ContainerHover,
          },
          [`${SidebarItemActive} &, ${SidebarItemActive} button&:hover`]: {
            backgroundColor: color.Background.ContainerActive,
          },
          'button&:focus-visible': {
            outline: `${toRem(2)} solid ${color.Primary.Main}`,
            outlineOffset: toRem(2),
          },
        },
      },
    },
  },
  defaultVariants: {
    size: '400',
  },
});
export type SidebarAvatarVariants = RecipeVariants<typeof SidebarAvatar>;

export const SidebarFolder = recipe({
  base: [
    ContainerColor({ variant: 'Background' }),
    {
      padding: config.space.S100,
      width: toRem(42),
      minHeight: toRem(42),
      display: 'flex',
      flexWrap: 'wrap',
      outline: `${config.borderWidth.B300} solid ${color.Background.ContainerLine}`,
      position: 'relative',

      selectors: {
        'button&': {
          cursor: 'pointer',
        },
      },
    },
    FocusOutline,
    DropTarget,
  ],
  variants: {
    state: {
      Close: {
        gap: toRem(2),
        borderRadius: config.radii.R400,
      },
      Open: {
        paddingLeft: 0,
        paddingRight: 0,
        flexDirection: 'column',
        alignItems: 'center',
        gap: config.space.S200,
        borderRadius: config.radii.R500,
      },
    },
  },
  defaultVariants: {
    state: 'Close',
  },
});
export type SidebarFolderVariants = RecipeVariants<typeof SidebarFolder>;

export const SidebarFolderDropTarget = recipe({
  base: {
    width: '100%',
    height: toRem(8),
    position: 'absolute',
    left: 0,
  },
  variants: {
    position: {
      Top: {
        top: toRem(-4),
      },
      Bottom: {
        bottom: toRem(-4),
      },
    },
  },
});
export type SidebarFolderDropTargetVariants = RecipeVariants<typeof SidebarFolderDropTarget>;

/** A main destination: its icon over an always-visible label, as in the phone's bottom bar. */
export const SidebarNavButton = style([
  DefaultReset,
  {
    width: toRem(64),
    padding: `${toRem(4)} 0`,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: toRem(3),
    borderRadius: toRem(8),
    color: color.Background.OnContainer,
    textDecoration: 'none',
    cursor: 'pointer',
    selectors: {
      '&:hover, &:focus': { textDecoration: 'none' },
      '&:focus-visible': {
        outline: `${toRem(2)} solid ${color.Primary.Main}`,
        outlineOffset: toRem(-2),
      },
    },
  },
]);

export const SidebarNavIcon = style({
  position: 'relative',
  width: toRem(44),
  height: toRem(30),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: toRem(8),
  selectors: {
    [`${SidebarNavButton}:hover &`]: { backgroundColor: color.Background.ContainerHover },
    [`${SidebarNavButton}[data-active=true] &`]: {
      backgroundColor: color.Primary.Container,
      color: color.Primary.OnContainer,
    },
  },
  '@media': {
    [MOTION_OK]: { transition: `background-color ${duration.Fast} ${easing.Standard}` },
  },
});

export const SidebarNavGlyph = style({ display: 'flex' });

export const SidebarNavBadge = style({
  pointerEvents: 'none',
  position: 'absolute',
  top: toRem(-4),
  left: toRem(26),
  display: 'flex',
  lineHeight: 0,
  borderRadius: toRem(999),
  boxShadow: `0 0 0 ${toRem(2)} ${color.Background.Container}`,
});

/** A long name takes a second line, at the soft hyphens and zero-width spaces of its copy. */
export const SidebarNavLabel = style({
  maxWidth: '100%',
  overflow: 'hidden',
  display: '-webkit-box',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: 2,
  textAlign: 'center',
  wordBreak: 'keep-all',
  fontSize: toRem(11),
  lineHeight: toRem(14),
  fontWeight: config.fontWeight.W500,
  opacity: 0.85,
  // Katakana names are a little wider than the rail.
  selectors: { '&:lang(ja)': { fontSize: toRem(10) } },
});

globalStyle(`${SidebarNavButton}[data-active=true] ${SidebarNavLabel}`, {
  fontWeight: config.fontWeight.W600,
  opacity: 1,
});

const ring = keyframes({
  '25%': { transform: 'rotate(12deg)' },
  '55%': { transform: 'rotate(-9deg)' },
  '80%': { transform: 'rotate(4deg)' },
});
/** The bell rings once by itself when something new needs you (`IconRing` is its hover). */
export const RingOnce = style({
  display: 'flex',
  transformOrigin: '50% 10%',
  '@media': { [MOTION_OK]: { animation: `${ring} 450ms ${easing.Standard}` } },
});
