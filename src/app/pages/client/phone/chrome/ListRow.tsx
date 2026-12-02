import React, { PointerEvent, ReactNode, useEffect, useRef } from 'react';
import classNames from 'classnames';
import { haptic } from '../../../../plugins/android/ui';
import { useRipple } from './ripple';
import * as css from './chrome.css';

const LONG_PRESS_MS = 500;
// A finger that moves further than this is scrolling, not pressing.
const MOVE_TOLERANCE_PX = 10;

type ListRowProps = {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Non-interactive content only (time, badge, check): the whole row is the button. */
  trailing?: ReactNode;
  onClick?: () => void;
  onLongPress?: () => void;
  height?: 56 | 72;
};

/** A list row with ripple, and a 500 ms long-press that ticks and swallows the next click. */
export function ListRow({
  leading,
  title,
  subtitle,
  trailing,
  onClick,
  onLongPress,
  height = 72,
}: ListRowProps) {
  const { ref, onPointerDown: ripple } = useRipple<HTMLButtonElement>();
  const timer = useRef<number>();
  const start = useRef<{ x: number; y: number }>();
  const suppressClick = useRef(false);

  const cancelPress = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    start.current = undefined;
  };

  useEffect(() => {
    const pending = timer;
    return () => window.clearTimeout(pending.current);
  }, []);

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    ripple(event);
    suppressClick.current = false;
    if (!onLongPress || event.button !== 0) return;
    start.current = { x: event.clientX, y: event.clientY };
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      suppressClick.current = true;
      haptic('tick');
      onLongPress();
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (!start.current) return;
    const moved = Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y);
    if (moved > MOVE_TOLERANCE_PX) cancelPress();
  };

  const handleClick = () => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    onClick?.();
  };

  const content = (
    <>
      {leading && <span className={css.listRowLeading}>{leading}</span>}
      <span className={css.listRowContent}>
        <span className={css.listRowText}>
          <span className={css.listRowTitle}>{title}</span>
          {subtitle && <span className={css.listRowSubtitle}>{subtitle}</span>}
        </span>
        {trailing && <span className={css.listRowTrailing}>{trailing}</span>}
      </span>
    </>
  );

  const className = classNames(css.listRow, css.listRowHeight[height]);

  if (!onClick && !onLongPress) {
    return <div className={className}>{content}</div>;
  }

  return (
    <button
      ref={ref}
      type="button"
      className={classNames(className, css.rippleHost)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
      onPointerLeave={cancelPress}
      // The WebView opens a context menu on long-press; the row handles it instead.
      onContextMenu={onLongPress ? (event) => event.preventDefault() : undefined}
      onClick={handleClick}
    >
      {content}
    </button>
  );
}
