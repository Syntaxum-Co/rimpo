/**
 * Layers (pushed screens, sheets) that the Android back gesture closes, in the order they
 * opened. Each layer owns one history entry, so the stack mirrors the layer entries on top of
 * the route entry. A layer that closes by itself stays in the stack as a dead entry until
 * history has gone back over it; the returned step counts tell the caller how far to go back.
 */
export type BackStack = {
  /** Registers an open layer. A second push of an id that is already in the stack is ignored. */
  push(id: string, close: () => void): void;
  /**
   * Marks a layer that closed by itself (not through back) as dead, without calling its
   * `close`. Returns whether it was still open. Call `flush` afterwards.
   */
  pop(id: string): boolean;
  /**
   * Drops the dead layers at the top of history and returns how many entries to go back over
   * them (`history.go(-n)`). `currentId` is the layer of the current history entry; when it
   * is not the top of the stack (something navigated on top, or replaced its entry), nothing
   * is dropped: the layers in the stack then sit under that navigation, so later flushes stop
   * at them, and their dead entries (if still in history) are skipped later by `handlePop`.
   */
  flush(currentId: string | undefined): number;
  /**
   * Reacts to a popstate whose entry holds `stateId`. Closes every open layer above that one,
   * topmost first; an entry without a layer (undefined) or with an unknown layer closes them
   * all. If back landed on a dead entry, returns how many entries to go back further.
   */
  handlePop(stateId: string | undefined): number;
};

// `buried`: a navigation happened on top of the layer's entry (or replaced it), so the entry
// is no longer at the top of history and a flush must not count it.
type Layer = { id: string; close: () => void; dead: boolean; buried: boolean };

export const createBackStack = (): BackStack => {
  const layers: Layer[] = [];

  const dropDeadTop = (stopAtBuried = false): number => {
    let count = 0;
    while (
      layers.length > 0 &&
      layers[layers.length - 1].dead &&
      !(stopAtBuried && layers[layers.length - 1].buried)
    ) {
      layers.pop();
      count += 1;
    }
    return count;
  };

  return {
    push(id, close) {
      if (layers.some((layer) => layer.id === id)) return;
      layers.push({ id, close, dead: false, buried: false });
    },

    pop(id) {
      const layer = layers.find((l) => l.id === id);
      if (!layer || layer.dead) return false;
      layer.dead = true;
      return true;
    },

    flush(currentId) {
      const top = layers[layers.length - 1];
      if (!top) return 0;
      if (top.id !== currentId) {
        layers.forEach((layer) => {
          // eslint-disable-next-line no-param-reassign
          layer.buried = true;
        });
        return 0;
      }
      // History is back on the top layer's own entry: that entry is on top again.
      top.buried = false;
      return dropDeadTop(true);
    },

    handlePop(stateId) {
      const keep = stateId === undefined ? 0 : layers.findIndex((l) => l.id === stateId) + 1;
      const closing = layers.splice(keep).reverse();
      closing.filter((layer) => !layer.dead).forEach((layer) => layer.close());
      return dropDeadTop();
    },
  };
};
