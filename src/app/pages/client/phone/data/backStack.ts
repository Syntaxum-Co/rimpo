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
   * is not the top of the stack (something navigated on top), nothing is dropped and the dead
   * entries are skipped later by `handlePop`.
   */
  flush(currentId: string | undefined): number;
  /**
   * Reacts to a popstate whose entry holds `stateId`. Closes every open layer above that one,
   * topmost first; an entry without a layer (undefined) or with an unknown layer closes them
   * all. If back landed on a dead entry, returns how many entries to go back further.
   */
  handlePop(stateId: string | undefined): number;
};

type Layer = { id: string; close: () => void; dead: boolean };

export const createBackStack = (): BackStack => {
  const layers: Layer[] = [];

  const dropDeadTop = (): number => {
    let count = 0;
    while (layers.length > 0 && layers[layers.length - 1].dead) {
      layers.pop();
      count += 1;
    }
    return count;
  };

  return {
    push(id, close) {
      if (layers.some((layer) => layer.id === id)) return;
      layers.push({ id, close, dead: false });
    },

    pop(id) {
      const layer = layers.find((l) => l.id === id);
      if (!layer || layer.dead) return false;
      layer.dead = true;
      return true;
    },

    flush(currentId) {
      const top = layers[layers.length - 1];
      if (!top || top.id !== currentId) return 0;
      return dropDeadTop();
    },

    handlePop(stateId) {
      const keep = stateId === undefined ? 0 : layers.findIndex((l) => l.id === stateId) + 1;
      const closing = layers.splice(keep).reverse();
      closing.filter((layer) => !layer.dead).forEach((layer) => layer.close());
      return dropDeadTop();
    },
  };
};
