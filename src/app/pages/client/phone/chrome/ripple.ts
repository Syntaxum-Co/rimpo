import { PointerEvent, PointerEventHandler, RefObject, useCallback, useRef } from 'react';
import * as css from './chrome.css';

/** Longer than either ripple animation (400 ms and 250 ms). */
const RIPPLE_MAX_MS = 600;

const prefersReducedMotion = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Touch feedback: a circle that grows from the touch point and fades out. The host element
 * needs `css.rippleHost` (relative, clipped). The span is not React-managed; it removes
 * itself when its animation ends, or after `RIPPLE_MAX_MS` at the latest.
 */
export function useRipple<T extends HTMLElement>(): {
  ref: RefObject<T>;
  onPointerDown: PointerEventHandler;
} {
  const ref = useRef<T>(null);

  const onPointerDown = useCallback((event: PointerEvent) => {
    const host = ref.current;
    if (!host || event.button !== 0) return;

    const span = document.createElement('span');
    span.setAttribute('aria-hidden', 'true');
    if (prefersReducedMotion()) {
      span.className = css.rippleFlat;
    } else {
      const rect = host.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      // Far enough to reach the farthest corner from the touch point.
      const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y));
      span.className = css.ripple;
      span.style.left = `${x - radius}px`;
      span.style.top = `${y - radius}px`;
      span.style.width = `${radius * 2}px`;
      span.style.height = `${radius * 2}px`;
    }
    // Also removed on a timer: where the animation does not run to its end (a WebView with
    // animations turned off), the span would otherwise stay as a grey film over the row.
    const remove = () => span.remove();
    span.addEventListener('animationend', remove, { once: true });
    window.setTimeout(remove, RIPPLE_MAX_MS);
    host.appendChild(span);
  }, []);

  return { ref, onPointerDown };
}
