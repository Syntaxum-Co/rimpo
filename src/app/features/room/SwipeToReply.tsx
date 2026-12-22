import React, { RefObject, useEffect, useRef } from 'react';
import { Icon } from 'folds';
import { Icons } from '../../icons';
import { haptic } from '../../plugins/android/ui';
import { MOTION_OK, duration, easing } from '../../styles/Motion.css';
import { canStartSwipe, readSwipe, SWIPE_THRESHOLD_PX, swipeOffset } from './swipeReply';
import * as css from './SwipeToReply.css';

const ROW = '[data-swipe-reply]';
// They use the finger themselves.
const OWN_GESTURE = 'input, textarea, [contenteditable=true], audio, video, [role=slider]';

/** Whether something between the finger and the row can itself scroll sideways. */
const scrollsSideways = (from: Element, row: Element): boolean => {
  for (let el: Element | null = from; el && el !== row; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth) {
      const { overflowX } = window.getComputedStyle(el);
      if (overflowX === 'auto' || overflowX === 'scroll') return true;
    }
  }
  return false;
};

type SwipeToReplyProps = {
  scrollRef: RefObject<HTMLElement>;
  onReply: (eventId: string) => void;
};

/**
 * Phones: a message pulled to the right is answered on release. The gesture moves the row and
 * the icon directly, so the timeline does not render again while a finger moves. Rows let the
 * browser pan only vertically (`touch-action`), so a scroll that wins cancels the pointer.
 */
export function SwipeToReply({ scrollRef, onReply }: SwipeToReplyProps) {
  const markRef = useRef<HTMLDivElement>(null);
  const reply = useRef(onReply);
  reply.current = onReply;

  useEffect(() => {
    const scroll = scrollRef.current;
    const mark = markRef.current;
    const frame = mark?.parentElement;
    if (!scroll || !mark || !frame) return undefined;

    let swipe:
      | { row: HTMLElement; pointerId: number; x: number; y: number; moving: boolean }
      | undefined;
    let armed = false;

    const move = (row: HTMLElement, offset: number, settle: boolean) => {
      const animated = settle && window.matchMedia(MOTION_OK).matches;
      const transition = animated ? `transform ${duration.Base} ${easing.Standard}` : 'none';
      row.style.setProperty('transition', transition);
      row.style.setProperty('transform', offset > 0 ? `translateX(${offset}px)` : 'none');
      mark.style.setProperty('opacity', String(Math.min(1, offset / SWIPE_THRESHOLD_PX)));
      mark.toggleAttribute('data-armed', armed);
    };

    const end = () => {
      if (!swipe) return;
      const { row, moving } = swipe;
      swipe = undefined;
      armed = false;
      if (moving) move(row, 0, true);
    };

    const handleDown = (evt: PointerEvent) => {
      end();
      if (evt.pointerType !== 'touch' || !evt.isPrimary) return;
      if (!canStartSwipe(evt.clientX, window.innerWidth)) return;
      const target = evt.target instanceof Element ? evt.target : undefined;
      const row = target?.closest<HTMLElement>(ROW);
      if (!target || !row || target.closest(OWN_GESTURE) || scrollsSideways(target, row)) return;
      swipe = { row, pointerId: evt.pointerId, x: evt.clientX, y: evt.clientY, moving: false };
    };

    const handleMove = (evt: PointerEvent) => {
      if (!swipe || evt.pointerId !== swipe.pointerId) return;
      const dx = evt.clientX - swipe.x;
      if (!swipe.moving) {
        const read = readSwipe(dx, evt.clientY - swipe.y);
        if (read === 'undecided') return;
        if (read === 'other') {
          swipe = undefined;
          return;
        }
        swipe.moving = true;
        const rect = swipe.row.getBoundingClientRect();
        const middle = rect.top + Math.min(rect.height, 64) / 2;
        mark.style.setProperty('top', `${middle - frame.getBoundingClientRect().top}px`);
      }
      const offset = swipeOffset(dx);
      const reached = offset >= SWIPE_THRESHOLD_PX;
      if (reached && !armed) haptic('tick');
      armed = reached;
      move(swipe.row, offset, false);
    };

    const handleUp = (evt: PointerEvent) => {
      if (!swipe || evt.pointerId !== swipe.pointerId) return;
      const id = armed ? swipe.row.getAttribute('data-message-id') : null;
      end();
      // A message still being sent has no ID to answer yet.
      if (id && !id.startsWith('~')) reply.current(id);
    };

    scroll.addEventListener('pointerdown', handleDown);
    scroll.addEventListener('pointermove', handleMove);
    scroll.addEventListener('pointerup', handleUp);
    scroll.addEventListener('pointercancel', end);
    return () => {
      end();
      scroll.removeEventListener('pointerdown', handleDown);
      scroll.removeEventListener('pointermove', handleMove);
      scroll.removeEventListener('pointerup', handleUp);
      scroll.removeEventListener('pointercancel', end);
    };
  }, [scrollRef]);

  return (
    <div ref={markRef} className={css.Mark} aria-hidden>
      <Icon size="100" src={Icons.ReplyArrow} />
    </div>
  );
}
