import { MouseEvent, PointerEvent, useCallback, useEffect, useRef } from 'react';

const LONG_PRESS_MS = 500;
// A finger that moves further than this is scrolling, not pressing.
const MOVE_TOLERANCE_PX = 10;

export type LongPressHandlers<T extends Element> = {
  onPointerDown: (event: PointerEvent<T>) => void;
  onPointerMove: (event: PointerEvent<T>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onPointerLeave: () => void;
  /** The WebView opens its own menu on long-press; the element handles it instead. */
  onContextMenu: (event: MouseEvent<T>) => void;
  /** Swallows the click that ends a long-press. */
  onClickCapture: (event: MouseEvent<T>) => void;
};

/**
 * Touch long-press: fires `onLongPress` after 500 ms without moving, and swallows the click
 * that follows. A `contextmenu` event (Android long-press, right click) fires it too, once.
 * Without `onLongPress` the handlers do nothing.
 */
export function useLongPress<T extends Element>(onLongPress?: () => void): LongPressHandlers<T> {
  const timer = useRef<number>();
  const start = useRef<{ x: number; y: number }>();
  const fired = useRef(false);
  const callback = useRef(onLongPress);
  callback.current = onLongPress;

  const cancel = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    start.current = undefined;
  }, []);

  useEffect(() => cancel, [cancel]);

  const onPointerDown = useCallback(
    (event: PointerEvent<T>) => {
      fired.current = false;
      cancel();
      if (!callback.current || event.button !== 0) return;
      start.current = { x: event.clientX, y: event.clientY };
      timer.current = window.setTimeout(() => {
        timer.current = undefined;
        fired.current = true;
        callback.current?.();
      }, LONG_PRESS_MS);
    },
    [cancel]
  );

  const onPointerMove = useCallback(
    (event: PointerEvent<T>) => {
      if (!start.current) return;
      const moved = Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y);
      if (moved > MOVE_TOLERANCE_PX) cancel();
    },
    [cancel]
  );

  const onContextMenu = useCallback(
    (event: MouseEvent<T>) => {
      if (!callback.current) return;
      event.preventDefault();
      if (fired.current) return;
      cancel();
      fired.current = true;
      callback.current();
    },
    [cancel]
  );

  const onClickCapture = useCallback((event: MouseEvent<T>) => {
    if (!fired.current) return;
    fired.current = false;
    event.preventDefault();
    event.stopPropagation();
  }, []);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu,
    onClickCapture,
  };
}
