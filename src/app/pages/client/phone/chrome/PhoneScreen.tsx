import React, { ReactNode, useLayoutEffect, useRef } from 'react';
import classNames from 'classnames';
import { NavigationType, useLocation, useNavigationType } from 'react-router-dom';
import * as css from './chrome.css';
import { captureScreenGhost, ScreenGhost } from './screenGhost';

type Motion = keyof typeof css.phoneScreenMotion;

const motionFor = (type: NavigationType): Motion => {
  if (type === NavigationType.Push) return 'push';
  if (type === NavigationType.Pop) return 'pop';
  return 'fade';
};

const reducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Removes the copy of the leaving screen if its animation never reports an end.
const GHOST_TIMEOUT_MS = 400;

type Current = { path: string; motion?: Motion; ghost?: ScreenGhost };

/**
 * One screen of the column. When it is replaced, its layout cleanup runs while its DOM is still
 * in the document (React removes the nodes after the cleanups), so `onLeave` can copy it.
 */
function ScreenPage({
  className,
  onLeave,
  children,
}: {
  className?: string;
  onLeave: (page: HTMLElement) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const leave = useRef(onLeave);
  leave.current = onLeave;
  useLayoutEffect(() => {
    const page = ref.current;
    return () => {
      if (page) leave.current(page);
    };
  }, []);
  return (
    <div ref={ref} data-phone-screen-page="" className={className}>
      {children}
    </div>
  );
}

/**
 * Full-height screen column. A new path slides in from the right on push while the previous
 * screen shifts left under it; back slides the leaving screen off to the right over the one
 * returning; replaces (tab switches) crossfade. The previous screen is a static, inert copy of
 * its DOM, taken in the commit that removes it. Reduced motion drops every transition.
 */
export function PhoneScreen({
  screen,
  children,
  fade,
  root,
  overlay,
}: {
  /** What this screen is; paths with the same one are the same screen. The path by default. */
  screen?: string;
  children: ReactNode;
  /** Crossfade this path change whatever the navigation type (e.g. tab switches). */
  fade?: boolean;
  /** A tab root: it sits on the content background. */
  root?: boolean;
  /** Floats over the screen without animating with it (the bottom bar). */
  overlay?: ReactNode;
}) {
  const location = useLocation();
  const pathname = screen ?? location.pathname;
  const navigationType = useNavigationType();
  const frameRef = useRef<HTMLDivElement>(null);
  // The motion is picked once per path: re-renders and same-path updates (search params,
  // a closed sheet's back entry) must not restart it, and the first screen does not animate.
  const current = useRef<Current>({ path: pathname });
  if (current.current.path !== pathname) {
    current.current = { path: pathname, motion: fade ? 'fade' : motionFor(navigationType) };
  }
  const { motion } = current.current;

  // Called by the leaving screen with the path it was rendered for. The frame unmounting as a
  // whole leaves the path unchanged, and nothing is copied.
  const copyLeavingScreen = (page: HTMLElement) => {
    const next = current.current;
    if (next.path === pathname) return;
    if ((next.motion === 'push' || next.motion === 'pop') && !reducedMotion()) {
      next.ghost = captureScreenGhost(page);
    }
  };

  useLayoutEffect(() => {
    const { ghost, motion: ghostMotion } = current.current;
    const page = frameRef.current?.querySelector<HTMLElement>(':scope > [data-phone-screen-page]');
    if (!ghost || !page || (ghostMotion !== 'push' && ghostMotion !== 'pop')) return undefined;
    current.current.ghost = undefined;
    ghost.element.className = classNames(
      css.phoneScreenGhost,
      css.phoneScreenGhostMotion[ghostMotion]
    );
    // Later siblings paint on top: under the new screen on push, over it on back.
    if (ghostMotion === 'push') page.before(ghost.element);
    else page.after(ghost.element);
    ghost.restoreScroll();
    const remove = () => ghost.element.remove();
    ghost.element.addEventListener('animationend', remove, { once: true });
    const timer = window.setTimeout(remove, GHOST_TIMEOUT_MS);
    return () => {
      window.clearTimeout(timer);
      remove();
    };
  }, [pathname]);

  return (
    <div
      ref={frameRef}
      data-testid="phone-screen"
      className={classNames(css.phoneScreenFrame, root && css.phoneScreenFrameRoot)}
    >
      <ScreenPage
        key={pathname}
        onLeave={copyLeavingScreen}
        className={classNames(css.phoneScreenPage, motion && css.phoneScreenMotion[motion])}
      >
        {children}
      </ScreenPage>
      {overlay}
    </div>
  );
}
