import React, { ReactNode, useRef } from 'react';
import classNames from 'classnames';
import { NavigationType, useLocation, useNavigationType } from 'react-router-dom';
import * as css from './chrome.css';

type Motion = keyof typeof css.phoneScreenMotion;

const motionFor = (type: NavigationType): Motion => {
  if (type === NavigationType.Push) return 'push';
  if (type === NavigationType.Pop) return 'pop';
  return 'fade';
};

/**
 * Full-height screen column. A new path slides in from the right on push, back slides the
 * previous screen in from the left, and replaces (tab switches) crossfade. CSS only: the
 * entering screen animates; the leaving one is gone at once.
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
  // The motion is picked once per path: re-renders and same-path updates (search params,
  // a closed sheet's back entry) must not restart it, and the first screen does not animate.
  const current = useRef<{ path: string; motion?: Motion }>({ path: pathname });
  if (current.current.path !== pathname) {
    current.current = { path: pathname, motion: fade ? 'fade' : motionFor(navigationType) };
  }
  const { motion } = current.current;

  return (
    <div
      data-testid="phone-screen"
      className={classNames(css.phoneScreenFrame, root && css.phoneScreenFrameRoot)}
    >
      <div
        key={pathname}
        className={classNames(css.phoneScreenPage, motion && css.phoneScreenMotion[motion])}
      >
        {children}
      </div>
      {overlay}
    </div>
  );
}
