import React, { ReactNode, useEffect, useState } from 'react';
import classNames from 'classnames';
import { MOTION_OK } from '../../styles/Motion.css';
import * as css from './Room.css';

const CLOSE_MS = 180;

/** The dock for members and threads: slides in, and keeps what it showed while it slides out. */
export function SidePanel({ children }: { children?: ReactNode }) {
  const [shown, setShown] = useState<ReactNode>(children);
  const open = !!children;
  if (open && shown !== children) setShown(children);

  useEffect(() => {
    if (open) return undefined;
    if (!window.matchMedia(MOTION_OK).matches) {
      setShown(undefined);
      return undefined;
    }
    const timer = window.setTimeout(() => setShown(undefined), CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open && !shown) return null;
  return (
    <div
      className={classNames(css.SidePanelDock, !open && css.SidePanelClosing)}
      aria-hidden={!open || undefined}
    >
      {open ? children : shown}
    </div>
  );
}
