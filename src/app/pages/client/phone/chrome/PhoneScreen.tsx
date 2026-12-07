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
 * Full-height screen column. A new path slides in from the right on push while the previous
 * screen shifts left under it; back slides the leaving screen off to the right over the one
 * returning; replaces (tab switches) crossfade. The previous screen is a static, inert copy of
 * its DOM: the real one unmounts at once, as before. Reduced motion drops every transition.
 */
export function PhoneScreen({
  children,
  fade,
  root,
  overlay,
}: {
  children: ReactNode;
  /** Crossfade this path change whatever the navigation type (e.g. tab switches). */
  fade?: boolean;
  /** A tab root: it sits on the content background. */
  root?: boolean;
  /** Floats over the screen without animating with it (the bottom bar). */
  overlay?: ReactNode;
}) {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const pageRef = useRef<HTMLDivElement>(null);
  // The motion is picked once per path: re-renders and same-path updates (search params,
  // a closed sheet's back entry) must not restart it, and the first screen does not animate.
  const current = useRef<Current>({ path: pathname });
  if (current.current.path !== pathname) {
    const motion = fade ? 'fade' : motionFor(navigationType);
    // The leaving screen is still mounted while the new one renders: copy it now.
    const leaving = pageRef.current;
    const ghost =
      motion !== 'fade' && leaving && !reducedMotion() ? captureScreenGhost(leaving) : undefined;
    current.current = { path: pathname, motion, ghost };
  }
  const { motion } = current.current;

  useLayoutEffect(() => {
    const { ghost, motion: ghostMotion } = current.current;
    const page = pageRef.current;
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
      data-testid="phone-screen"
      className={classNames(css.phoneScreenFrame, root && css.phoneScreenFrameRoot)}
    >
      <div
        key={pathname}
        ref={pageRef}
        data-phone-screen-page=""
        className={classNames(css.phoneScreenPage, motion && css.phoneScreenMotion[motion])}
      >
        {children}
      </div>
      {overlay}
    </div>
  );
}
