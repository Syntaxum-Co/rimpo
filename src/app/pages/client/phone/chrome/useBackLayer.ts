import { useEffect, useRef } from 'react';
import { createBackStack } from '../data/backStack';

type LayerState = { rimpoLayer?: unknown } | null | undefined;

const stack = createBackStack();
let listening = false;
let nextId = 0;

const layerOf = (state: LayerState): string | undefined =>
  typeof state?.rimpoLayer === 'string' ? state.rimpoLayer : undefined;

const listen = () => {
  if (listening) return;
  listening = true;
  window.addEventListener('popstate', (event) => stack.handlePop(layerOf(event.state)));
};

/**
 * Lets the Android back gesture close a layer (sheet, pushed screen). While `open`, the layer
 * owns one history entry; back calls `onClose`. Closing it any other way goes back over that
 * entry once.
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
      pendingClose.current = window.setTimeout(() => {
        pendingClose.current = undefined;
        const id = idRef.current;
        idRef.current = undefined;
        if (id === undefined || !stack.pop(id)) return;
        // If something navigated on top of the entry meanwhile, leave history alone: the
        // stale entry then works as a plain entry for the previous screen.
        if (layerOf(window.history.state) === id) window.history.back();
      }, 0);
    };
  }, [open]);
}
