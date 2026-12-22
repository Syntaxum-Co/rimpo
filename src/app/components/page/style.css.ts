import { globalStyle, style } from '@vanilla-extract/css';
import { recipe, RecipeVariants } from '@vanilla-extract/recipes';
import { DefaultReset, color, config, toRem } from 'folds';
import { rimpoSidebar } from '../../../colors.css';
import { TABLET_BREAKPOINT } from '../../hooks/useScreenSize';

export const PageNav = recipe({
  variants: {
    size: {
      '400': {
        width: toRem(256),
      },
      '300': {
        width: toRem(222),
      },
    },
  },
  defaultVariants: {
    size: '400',
  },
});
export type PageNavVariants = RecipeVariants<typeof PageNav>;

/** Set on a workspace sidebar once its width was dragged; without it the defaults below rule. */
export const NAV_WIDTH_VAR = '--rimpo-nav-width';

export const WorkspacePageNav = style({
  position: 'relative',
  width: `var(${NAV_WIDTH_VAR}, ${toRem(248)})`,
  // However wide it was dragged, the conversation keeps most of a small window.
  maxWidth: '38vw',
  '@media': {
    [`(max-width: ${TABLET_BREAKPOINT}px)`]: { width: `var(${NAV_WIDTH_VAR}, ${toRem(224)})` },
  },
});

/** Straddles the sidebar's right edge; the line shows on hover, focus and while dragging. */
export const NavResizer = style({
  position: 'absolute',
  top: 0,
  bottom: 0,
  right: toRem(-5),
  zIndex: 2,
  width: toRem(9),
  cursor: 'col-resize',
  touchAction: 'none',
  outline: 'none',
  '::after': {
    content: '',
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: toRem(3),
    width: toRem(3),
    backgroundColor: color.Primary.Main,
    opacity: 0,
    transition: 'opacity 120ms ease-out',
  },
  selectors: {
    '&:hover::after, &:focus-visible::after, &[data-dragging=true]::after': { opacity: 1 },
  },
});

/** The content beside the petrol navigation: a panel with soft corners on that side. */
export const ContentPanel = style({
  display: 'flex',
  flexGrow: 1,
  minWidth: 0,
  minHeight: 0,
  overflow: 'hidden',
  borderRadius: `${toRem(14)} 0 0 ${toRem(14)}`,
});

/** In the light theme the list and the content are one panel: a hairline parts them. */
export const JoinedPanel = style({ borderRadius: 0 });
export const LightPageNav = style({
  borderRight: `1px solid ${color.Background.ContainerLine}`,
});

/** The petrol under the navigation and the panel's corners, a little lighter at the top. */
export const Workspace = style({
  backgroundColor: rimpoSidebar,
  backgroundImage: `linear-gradient(180deg, #21404B 0%, ${rimpoSidebar} 55%)`,
});
// The navigation bar lets that light through, so it is not cut where the bar ends.
globalStyle(`${Workspace} > div > nav`, { backgroundColor: 'transparent' });

export const PageNavFilter = style({
  flexShrink: 0,
  padding: `${config.space.S200} ${config.space.S200} 0 ${config.space.S300}`,
});

export const PageNavHeader = recipe({
  base: {
    padding: `0 ${config.space.S200} 0 ${config.space.S300}`,
    flexShrink: 0,
    selectors: {
      'button&': {
        cursor: 'pointer',
      },
      'button&[aria-pressed=true]': {
        backgroundColor: color.Background.ContainerActive,
      },
      'button&:hover, button&:focus-visible': {
        backgroundColor: color.Background.ContainerHover,
      },
      'button&:active': {
        backgroundColor: color.Background.ContainerActive,
      },
    },
  },

  variants: {
    outlined: {
      true: {
        borderBottomWidth: 1,
      },
    },
  },
  defaultVariants: {
    outlined: true,
  },
});
export type PageNavHeaderVariants = RecipeVariants<typeof PageNavHeader>;

export const PageNavContent = style({
  minHeight: '100%',
  padding: config.space.S200,
  paddingRight: 0,
  paddingBottom: config.space.S700,
});

export const PageHeader = recipe({
  base: {
    paddingLeft: config.space.S400,
    paddingRight: config.space.S200,
  },
  variants: {
    balance: {
      true: {
        paddingLeft: config.space.S200,
      },
    },
    outlined: {
      true: {
        borderBottomWidth: config.borderWidth.B300,
      },
    },
  },
  defaultVariants: {
    outlined: true,
  },
});
export type PageHeaderVariants = RecipeVariants<typeof PageHeader>;

export const PageContent = style([
  DefaultReset,
  {
    paddingTop: config.space.S400,
    paddingLeft: config.space.S400,
    paddingRight: 0,
    paddingBottom: toRem(100),
  },
]);

export const PageHeroEmpty = style([
  DefaultReset,
  {
    padding: config.space.S400,
    borderRadius: config.radii.R400,
    minHeight: toRem(450),
  },
]);

export const PageHeroSection = style([
  DefaultReset,
  {
    padding: '40px 0',
    maxWidth: toRem(466),
    width: '100%',
    margin: 'auto',
  },
]);

export const PageContentCenter = style([
  DefaultReset,
  {
    maxWidth: toRem(964),
    width: '100%',
    margin: 'auto',
  },
]);
