/**
 * Layers (pushed screens, sheets) that the Android back gesture closes, in the order they
 * opened. Each open layer owns one history entry; `handlePop` receives the layer id stored
 * in the entry that back landed on and closes every layer above it.
 */
export type BackStack = {
  /** Registers an open layer. A second push of an id that is already open is ignored. */
  push(id: string, close: () => void): void;
  /**
   * Removes a layer that closed by itself (not through back) without calling its `close`.
   * Returns whether it was still open. The caller then goes back over the layer's entry; that
   * popstate lands on the layer below, so nothing else closes.
   */
  pop(id: string): boolean;
  /**
   * Reacts to a popstate whose entry holds `stateId`. Closes every layer above that one,
   * topmost first; an entry without a layer (undefined) or with an unknown, stale layer
   * closes them all.
   */
  handlePop(stateId: string | undefined): void;
};

type Layer = { id: string; close: () => void };

export const createBackStack = (): BackStack => {
  const layers: Layer[] = [];

  return {
    push(id, close) {
      if (layers.some((layer) => layer.id === id)) return;
      layers.push({ id, close });
    },

    pop(id) {
      const index = layers.findIndex((layer) => layer.id === id);
      if (index === -1) return false;
      layers.splice(index, 1);
      return true;
    },

    handlePop(stateId) {
      const keep = stateId === undefined ? 0 : layers.findIndex((l) => l.id === stateId) + 1;
      const closing = layers.splice(keep).reverse();
      closing.forEach((layer) => layer.close());
    },
  };
};
