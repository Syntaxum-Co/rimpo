import React, { ComponentProps, CSSProperties, MutableRefObject, ReactNode } from 'react';
import { Box, Header, Line, Scroll, Text, as } from 'folds';
import classNames from 'classnames';
import { useAtom } from 'jotai';
import { ContainerColor } from '../../styles/ContainerColor.css';
import * as css from './style.css';
import { ThemeKind, useTheme } from '../../hooks/useTheme';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { workspaceNavTheme } from '../../../colors.css';
import { navWidthAtom } from '../../state/navWidth';
import { NavResizer } from './NavResizer';

type PageRootProps = {
  nav: ReactNode;
  children: ReactNode;
  /** The app's own pages, whose sidebar is petrol; settings dialogs have a plain one. */
  workspace?: boolean;
};

export function PageRoot({ nav, children, workspace }: PageRootProps) {
  const screenSize = useScreenSizeContext();

  const dark = useTheme().kind === ThemeKind.Dark;

  if (workspace && screenSize !== ScreenSize.Mobile) {
    return (
      <Box grow="Yes" className={css.Workspace}>
        {nav}
        <div className={classNames(css.ContentPanel, !dark && css.JoinedPanel)}>{children}</div>
      </Box>
    );
  }
  return (
    <Box grow="Yes" className={ContainerColor({ variant: 'Background' })}>
      {nav}
      {screenSize !== ScreenSize.Mobile && (
        <Line variant="Background" size="300" direction="Vertical" />
      )}
      {children}
    </Box>
  );
}

type ClientDrawerLayoutProps = {
  children: ReactNode;
  workspace?: boolean;
};
export function PageNav({
  size,
  children,
  workspace,
}: ClientDrawerLayoutProps & css.PageNavVariants) {
  const screenSize = useScreenSizeContext();
  const isMobile = screenSize === ScreenSize.Mobile;
  const resizable = !!workspace && !isMobile;
  const [width, setWidth] = useAtom(navWidthAtom);
  const dark = useTheme().kind === ThemeKind.Dark;

  return (
    <Box
      grow={isMobile ? 'Yes' : undefined}
      style={
        resizable && width !== undefined
          ? ({ [css.NAV_WIDTH_VAR]: `${width}px` } as CSSProperties)
          : undefined
      }
      className={classNames(
        css.PageNav({ size }),
        // Petrol beside the petrol rail in dark; in light it is part of the light panel.
        workspace && dark && workspaceNavTheme,
        resizable && !dark && css.LightPageNav,
        workspace && ContainerColor({ variant: 'Background' }),
        resizable && css.WorkspacePageNav
      )}
      shrink={isMobile ? 'Yes' : 'No'}
    >
      <Box grow="Yes" direction="Column">
        {children}
      </Box>
      {resizable && <NavResizer width={width} onResize={setWidth} />}
    </Box>
  );
}

/** What stays above a sidebar's scrolling list, such as its filter. */
export function PageNavFilter({ children }: { children: ReactNode }) {
  return <div className={css.PageNavFilter}>{children}</div>;
}

export const PageNavHeader = as<'header', css.PageNavHeaderVariants>(
  ({ className, outlined, ...props }, ref) => (
    <Header
      className={classNames(css.PageNavHeader({ outlined }), className)}
      variant="Background"
      size="600"
      {...props}
      ref={ref}
    />
  )
);

export function PageNavContent({
  scrollRef,
  children,
}: {
  children: ReactNode;
  scrollRef?: MutableRefObject<HTMLDivElement | null>;
}) {
  return (
    <Box grow="Yes" direction="Column">
      <Scroll
        ref={scrollRef}
        variant="Background"
        direction="Vertical"
        size="300"
        hideTrack
        visibility="Hover"
      >
        <div className={css.PageNavContent}>{children}</div>
      </Scroll>
    </Box>
  );
}

export const Page = as<'div'>(({ className, ...props }, ref) => (
  <Box
    grow="Yes"
    direction="Column"
    className={classNames(ContainerColor({ variant: 'Surface' }), className)}
    {...props}
    ref={ref}
  />
));

export const PageHeader = as<'div', css.PageHeaderVariants>(
  ({ className, outlined, balance, ...props }, ref) => (
    <Header
      as="header"
      size="600"
      className={classNames(css.PageHeader({ balance, outlined }), className)}
      {...props}
      ref={ref}
    />
  )
);

export const PageContent = as<'div'>(({ className, ...props }, ref) => (
  <div className={classNames(css.PageContent, className)} {...props} ref={ref} />
));

export function PageHeroEmpty({ children }: { children: ReactNode }) {
  return (
    <Box
      className={classNames(ContainerColor({ variant: 'SurfaceVariant' }), css.PageHeroEmpty)}
      direction="Column"
      alignItems="Center"
      justifyContent="Center"
      gap="200"
    >
      {children}
    </Box>
  );
}

export const PageHeroSection = as<'div', ComponentProps<typeof Box>>(
  ({ className, ...props }, ref) => (
    <Box
      direction="Column"
      className={classNames(css.PageHeroSection, className)}
      {...props}
      ref={ref}
    />
  )
);

export function PageHero({
  icon,
  title,
  subTitle,
  children,
}: {
  icon: ReactNode;
  title: ReactNode;
  subTitle: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Box direction="Column" gap="400">
      <Box direction="Column" alignItems="Center" gap="200">
        {icon}
      </Box>
      <Box as="h2" direction="Column" gap="200" alignItems="Center">
        <Text align="Center" size="H2">
          {title}
        </Text>
        <Text align="Center" priority="400">
          {subTitle}
        </Text>
      </Box>
      {children}
    </Box>
  );
}

export const PageContentCenter = as<'div'>(({ className, ...props }, ref) => (
  <div className={classNames(css.PageContentCenter, className)} {...props} ref={ref} />
));
