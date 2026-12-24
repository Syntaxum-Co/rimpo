import React, { PointerEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import classNames from 'classnames';
import { duration } from '../../../../styles/Motion.css';
import { useBackLayer } from './useBackLayer';
import { useFieldInView } from './useFieldInView';
import * as css from './chrome.css';

// Matches the slide-down transition, so the sheet unmounts once it is off screen.
const EXIT_MS = parseInt(duration.Slow, 10);
// Dragging past this share of the sheet height, or flinging faster than this, dismisses it.
const DISMISS_SHARE = 0.25;
const FLING_PX_PER_MS = 0.5;
// A finger that stopped for longer than this before lifting is not flinging.
const FLING_WINDOW_MS = 100;

// Open sheets, oldest first: Escape closes only the last one.
const openSheets: object[] = [];

type Drag = { pointerId: number; startY: number; lastY: number; lastT: number; velocity: number };

const clearDragStyle = (panel: HTMLElement | null, scrim: HTMLElement | null) => {
  panel?.style.removeProperty('transition');
  panel?.style.removeProperty('transform');
  scrim?.style.removeProperty('transition');
  scrim?.style.removeProperty('opacity');
};

type BottomSheetProps = {
  open: boolean;
  /** Leaves a step of the sheet; Escape does this before it closes. */
  onBack?: () => void;
  onClose: () => void;
  title?: string;
  /** Accessible name when the sheet shows no title. */
  label?: string;
  children: ReactNode;
};

/** Modal sheet: slides up over a scrim; closes by drag, scrim tap, Escape or back. */
export function BottomSheet({ open, onBack, onClose, title, label, children }: BottomSheetProps) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>();
  /** What had the focus. */
  const before = useRef<HTMLElement>();

  useBackLayer(open, onClose);

  useEffect(() => {
    if (open) {
      const { activeElement } = document;
      if (activeElement instanceof HTMLElement && !panelRef.current?.contains(activeElement)) {
        before.current = activeElement;
      }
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
    // A sheet reopened during its exit may still hold the position a drag dismissed it from.
    clearDragStyle(panelRef.current, scrimRef.current);
    const frame = window.requestAnimationFrame(() => setShown(true));
    return () => window.cancelAnimationFrame(frame);
  }, [open, mounted]);

  // Move focus into the sheet, and back to where it was once the sheet is gone. A field that
  // takes the focus by itself keeps it.
  useEffect(() => {
    if (!mounted) return undefined;
    const previous = before.current;
    if (!panelRef.current?.contains(document.activeElement)) {
      panelRef.current?.focus({ preventScroll: true });
    }
    return () => previous?.focus({ preventScroll: true });
  }, [mounted]);

  useFieldInView(bodyRef, mounted);

  // Escape closes it too (keyboards, desktop testing). Depends on `open` only, so a new
  // onClose each render does not move this sheet to the top of `openSheets`.
  const closeRef = useRef(onClose);
  closeRef.current = onBack ?? onClose;
  useEffect(() => {
    if (!open) return undefined;
    const token = {};
    openSheets.push(token);
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && openSheets[openSheets.length - 1] === token) {
        closeRef.current();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      openSheets.splice(openSheets.indexOf(token), 1);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const setDragStyle = (offset: number) => {
    const panel = panelRef.current;
    const scrim = scrimRef.current;
    if (!panel || !scrim) return;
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
    const dismissed =
      event.type === 'pointerup' &&
      offset > 0 &&
      (offset >= height * DISMISS_SHARE ||
        (current.velocity > FLING_PX_PER_MS && event.timeStamp - current.lastT < FLING_WINDOW_MS));
    const panel = panelRef.current;
    const scrim = scrimRef.current;
    clearDragStyle(panel, scrim);
    if (!dismissed) return; // the transition carries it back up from where it was released
    // Slide on down from the release point; clearing the inline position would first pull
    // it back toward the open position until the closed class applies.
    if (panel) panel.style.transform = 'translateY(100%)';
    if (scrim) scrim.style.opacity = '0';
    onClose();
  };

  if (!mounted) return null;

  return createPortal(
    <div className={classNames(css.sheetRoot, shown && css.sheetShown)} data-phone-sheet>
      <div ref={scrimRef} className={css.sheetScrim} aria-hidden onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title ?? label}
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
        <div ref={bodyRef} className={css.sheetBody}>
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
