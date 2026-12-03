import { useEffect, useRef } from 'react';
import { createBackStack } from '../data/backStack';

type LayerState = { rimpoLayer?: unknown } | null | undefined;

const stack = createBackStack();
let listening = false;
let nextId = 0;

const layerOf = (state: LayerState): string | undefined =>
  typeof state?.rimpoLayer === 'string' ? state.rimpoLayer : undefined;

// History moves still owed: layer close timers that have not run, and back steps whose
// popstate has not arrived. `afterLayersClose` waits for both to reach zero.
let closing = 0;
let backInFlight = 0;

const goBack = (steps: number) => {
  if (steps <= 0) return;
  backInFlight += 1;
  window.history.go(-steps);
};

const listen = () => {
  if (listening) return;
  listening = true;
  // Landing on the entry of a layer that already closed skips over it.
  window.addEventListener('popstate', (event) => {
    if (backInFlight > 0) backInFlight -= 1;
    goBack(stack.handlePop(layerOf(event.state)));
  });
};

// Layers that close in the same tick (a sheet and the screen under it) go back in one step:
// history.back() is async, so separate calls would each see the same current entry.
let flushPending = false;
const flushSoon = () => {
  if (flushPending) return;
  flushPending = true;
  window.setTimeout(() => {
    flushPending = false;
    goBack(stack.flush(layerOf(window.history.state)));
  }, 0);
};

const SETTLE_POLL_MS = 16;
// A back step whose popstate never comes must not hold the caller forever.
const SETTLE_TIMEOUT_MS = 1000;

/**
 * Runs `callback` once the layers that just closed have gone back over their history entries,
 * so a `navigate(..., { replace: true })` there replaces the screen's own entry rather than a
 * sheet's. Call it right after closing the layers.
 */
export function afterLayersClose(callback: () => void): void {
  const started = Date.now();
  const check = () => {
    const pending = closing > 0 || flushPending || backInFlight > 0;
    if (pending && Date.now() - started < SETTLE_TIMEOUT_MS) {
      window.setTimeout(check, SETTLE_POLL_MS);
      return;
    }
    backInFlight = 0;
    callback();
  };
  window.setTimeout(check, SETTLE_POLL_MS);
}

/**
 * Lets the Android back gesture close a layer (sheet, pushed screen). While `open`, the layer
 * owns one history entry; back calls `onClose`. Closing it any other way goes back over that
 * entry, together with any other layer that closed in the same tick. If something navigated
 * on top of the entry first, the entry is skipped when back reaches it instead.
 */
export function useBackLayer(open: boolean, onClose: () => void): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const idRef = useRef<string>();
  const pendingClose = useRef<number>();

  useEffect(() => {
    if (!open) return undefined;
    listen();

    if (pendingClose.current !== undefined) {
      // StrictMode re-ran the effect right after its cleanup: keep the same entry.
      window.clearTimeout(pendingClose.current);
      pendingClose.current = undefined;
      closing -= 1;
    }
    if (idRef.current === undefined) {
      nextId += 1;
      const id = `layer-${nextId}`;
      idRef.current = id;
      stack.push(id, () => {
        idRef.current = undefined;
        closeRef.current();
      });
      // Keep the router's state on the entry so it still sees the same location.
      window.history.pushState({ ...window.history.state, rimpoLayer: id }, '');
    }

    return () => {
      closing += 1;
      pendingClose.current = window.setTimeout(() => {
        pendingClose.current = undefined;
        closing -= 1;
        const id = idRef.current;
        idRef.current = undefined;
        if (id !== undefined && stack.pop(id)) flushSoon();
      }, 0);
    };
  }, [open]);
}

/** `useBackLayer` as a component, for layers rendered inside callbacks where hooks can't run. */
export function BackLayer({ open, onClose }: { open: boolean; onClose: () => void }): null {
  useBackLayer(open, onClose);
  return null;
}
