import React, { PointerEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { useBackLayer } from './useBackLayer';
import * as css from './chrome.css';

// Matches the slide-down transition, so the sheet unmounts once it is off screen.
const EXIT_MS = 250;
// Dragging past this share of the sheet height, or flinging faster than this, dismisses it.
const DISMISS_SHARE = 0.25;
const FLING_PX_PER_MS = 0.5;
// A finger that stopped for longer than this before lifting is not flinging.
const FLING_WINDOW_MS = 100;

type Drag = { pointerId: number; startY: number; lastY: number; lastT: number; velocity: number };

type BottomSheetProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
};

/** Modal sheet: slides up over a scrim; closes by drag, scrim tap, Escape or back. */
export function BottomSheet({ open, onClose, title, children }: BottomSheetProps) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>();

  useBackLayer(open, onClose);

  useEffect(() => {
    if (open) {
      setMounted(true);
      return undefined;
    }
    setShown(false);
    const timer = window.setTimeout(() => setMounted(false), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Paint the closed position first, then slide up.
  useEffect(() => {
    if (!open || !mounted) return undefined;
    const frame = window.requestAnimationFrame(() => setShown(true));
    return () => window.cancelAnimationFrame(frame);
  }, [open, mounted]);

  // Move focus into the sheet, and back to where it was once the sheet is gone.
  useEffect(() => {
    if (!mounted) return undefined;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus({ preventScroll: true });
    return () => previous?.focus({ preventScroll: true });
  }, [mounted]);

  // Escape closes it too (keyboards, desktop testing).
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const setDragStyle = (offset: number | undefined) => {
    const panel = panelRef.current;
    const scrim = scrimRef.current;
    if (!panel || !scrim) return;
    if (offset === undefined) {
      panel.style.removeProperty('transition');
      panel.style.removeProperty('transform');
      scrim.style.removeProperty('transition');
      scrim.style.removeProperty('opacity');
      return;
    }
    panel.style.transition = 'none';
    panel.style.transform = `translateY(${offset}px)`;
    scrim.style.transition = 'none';
    scrim.style.opacity = String(Math.max(0, 1 - offset / panel.offsetHeight));
  };

  const handleDragStart = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !open) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastT: event.timeStamp,
      velocity: 0,
    };
  };

  const handleDragMove = (event: PointerEvent<HTMLDivElement>) => {
    const { current } = drag;
    if (!current || current.pointerId !== event.pointerId) return;
    const elapsed = event.timeStamp - current.lastT;
    if (elapsed > 0) current.velocity = (event.clientY - current.lastY) / elapsed;
    current.lastY = event.clientY;
    current.lastT = event.timeStamp;
    setDragStyle(Math.max(0, event.clientY - current.startY));
  };

  const handleDragEnd = (event: PointerEvent<HTMLDivElement>) => {
    const { current } = drag;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = undefined;
    const offset = Math.max(0, current.lastY - current.startY);
    const height = panelRef.current?.offsetHeight ?? 0;
    // Clearing the inline position lets the transition carry the sheet from where it was
    // released, back up or off screen.
    setDragStyle(undefined);
    const dismissed =
      event.type === 'pointerup' &&
      offset > 0 &&
      (offset >= height * DISMISS_SHARE ||
        (current.velocity > FLING_PX_PER_MS && event.timeStamp - current.lastT < FLING_WINDOW_MS));
    if (dismissed) onClose();
  };

  if (!mounted) return null;

  return createPortal(
    <div className={classNames(css.sheetRoot, shown && css.sheetShown)}>
      <div ref={scrimRef} className={css.sheetScrim} aria-hidden onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={css.sheetPanel}
      >
        <div
          data-chrome
          className={css.sheetDragZone}
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
        >
          <div className={css.sheetHandle} />
          {title && <h2 className={css.sheetTitle}>{title}</h2>}
        </div>
        <div className={css.sheetBody}>{children}</div>
      </div>
    </div>,
    document.body
  );
}
