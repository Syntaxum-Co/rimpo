import { useCallback, useEffect } from 'react';
import { atom, useAtomValue, useSetAtom, useStore } from 'jotai';
import { useQueryClient } from '@tanstack/react-query';
import { EventStatus, MatrixEvent, Room, RoomEvent } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { openNotesRoom } from '../notes/notesRoom';
import { Task, taskOf } from './taskContent';
import { LoadedTask } from './taskEvents';
import { getTaskTracker } from './TaskTracker';
import { useCreateTask } from './useCreateTask';
import { taskQuery } from './useTask';

/** A task written in My day that the server doesn't have yet. */
export type NewTask = {
  /** Also the transaction ID of its message, so that sending again never makes two. */
  key: string;
  task: Pick<Task, 'title' | 'due'>;
  /** Without one it goes to Notes, whose room may have to be created first. */
  roomId?: string;
  ts: number;
  failed: boolean;
  /** Its message in the room, once there is one. */
  event?: MatrixEvent;
};

// In memory only: like a draft for an encrypted room, its words are not written to the disk.
export const newTasksAtom = atom<NewTask[]>([]);
const changeAtom = atom(null, (get, set, key: string, change: Partial<NewTask>) =>
  set(
    newTasksAtom,
    get(newTasksAtom).map((each) => (each.key === key ? { ...each, ...change } : each))
  )
);
const removeAtom = atom(null, (get, set, key: string) =>
  set(
    newTasksAtom,
    get(newTasksAtom).filter((each) => each.key !== key)
  )
);

let made = 0;

/** Lists a task at once and sends it. `sent` answers when the server has it. */
export const useAddTask = () => {
  const mx = useMatrixClient();
  const store = useStore();
  const { t } = useTranslation();
  const createTask = useCreateTask();

  const send = useCallback(
    async ({ key, task, roomId, event }: NewTask): Promise<{ room: Room; eventId: string }> => {
      store.set(changeAtom, key, { failed: false });
      try {
        const room = mx.getRoom(roomId ?? (await openNotesRoom(mx, t('SelfChat.title'))));
        if (!room) throw new Error('The room is not here');
        const sent = event
          ? await mx.resendEvent(event, room)
          : await createTask(room, { ...task, owner: mx.getSafeUserId() }, undefined, key);
        return { room, eventId: sent.event_id };
      } catch (error) {
        store.set(changeAtom, key, { failed: true });
        throw error;
      }
    },
    [mx, store, t, createTask]
  );
  const add = useCallback(
    (task: NewTask['task'], roomId?: string) => {
      made += 1;
      const ts = Date.now();
      const fresh: NewTask = { key: `rimpo-task-${ts}-${made}`, task, roomId, ts, failed: false };
      store.set(newTasksAtom, [...store.get(newTasksAtom), fresh]);
      return { key: fresh.key, sent: send(fresh) };
    },
    [store, send]
  );
  const retry = useCallback(
    async (key: string) => {
      const known = store.get(newTasksAtom).find((each) => each.key === key);
      return known?.failed ? send(known) : undefined;
    },
    [store, send]
  );
  const discard = useCallback(
    (key: string) => {
      const event = store.get(newTasksAtom).find((each) => each.key === key)?.event;
      store.set(removeAtom, key);
      if (event?.status === EventStatus.NOT_SENT) mx.cancelPendingEvent(event);
    },
    [mx, store]
  );
  return { add, retry, discard };
};

/**
 * Follows the tasks this device sends, wherever they were made. One that the server took goes on
 * the list without waiting for sync. One that wasn't sent may also be sent again, or deleted, in
 * its conversation.
 */
export const useFollowNewTasks = () => {
  const mx = useMatrixClient();
  const client = useQueryClient();
  const store = useStore();
  const change = useSetAtom(changeAtom);
  const remove = useSetAtom(removeAtom);
  const waiting = useAtomValue(newTasksAtom).length > 0;

  useEffect(() => {
    const onEcho = (event: MatrixEvent, room: Room) => {
      const task = taskOf(event);
      if (!task) return;
      const key = store.get(newTasksAtom).find((each) => each.key === event.getTxnId())?.key;
      const { status } = event;
      const id = event.getId();
      if ((status === null || status === EventStatus.SENT) && id) {
        if (task.owner === mx.getSafeUserId()) {
          client.setQueryData<LoadedTask>(
            taskQuery(mx, room, id).queryKey,
            (known) =>
              known ?? {
                // A copy: the echo later takes the server's time, and the row would move.
                event: new MatrixEvent({
                  type: event.getType(),
                  room_id: room.roomId,
                  event_id: id,
                  sender: event.getSender(),
                  origin_server_ts: event.getTs(),
                  content: event.getOriginalContent(),
                }),
                changes: [],
              }
          );
          // Sync may bring it before the answer to sending it.
          if (status !== null || key) getTaskTracker(mx)?.add(room, id);
        }
        if (key) remove(key);
      } else if (key && status === EventStatus.CANCELLED) remove(key);
      else if (key) change(key, { event, failed: status === EventStatus.NOT_SENT });
    };
    mx.on(RoomEvent.LocalEchoUpdated, onEcho);
    return () => {
      mx.off(RoomEvent.LocalEchoUpdated, onEcho);
    };
  }, [mx, client, store, change, remove]);

  useEffect(() => {
    if (!waiting) return undefined;
    const ask = (evt: BeforeUnloadEvent) => evt.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [waiting]);
};
