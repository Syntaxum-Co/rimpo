import {
  MatrixClient,
  MatrixEvent,
  MatrixEventEvent,
  RelationType,
  RoomEvent,
} from 'matrix-js-sdk';

type Listener = (taskId: string) => void;

// The SDK files a decrypted relation after a few promise turns, not when `Decrypted` fires.
const AFTER_RELATIONS_MS = 50;

const hubs = new WeakMap<MatrixClient, Set<Listener>>();

/**
 * Tells that something references a message, which may be a change of a task. All cards share
 * the client's listeners.
 */
export const watchTasks = (mx: MatrixClient, listener: Listener): (() => void) => {
  let listeners = hubs.get(mx);
  if (!listeners) {
    const created = new Set<Listener>();
    const tell = (event: MatrixEvent) => {
      const relation = event.getRelation();
      const taskId = relation?.event_id;
      if (relation?.rel_type !== RelationType.Reference || !taskId || created.size === 0) return;
      const all = () => created.forEach((each) => each(taskId));
      all();
      setTimeout(all, AFTER_RELATIONS_MS);
    };
    mx.on(RoomEvent.Timeline, tell);
    mx.on(RoomEvent.LocalEchoUpdated, tell);
    mx.on(MatrixEventEvent.Decrypted, tell);
    hubs.set(mx, created);
    listeners = created;
  }
  const active = listeners;
  active.add(listener);
  return () => {
    active.delete(listener);
  };
};
