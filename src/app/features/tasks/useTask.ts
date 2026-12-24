import { useCallback, useEffect, useReducer, useState } from 'react';
import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { EventStatus, MatrixClient, MatrixEvent, RelationType, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { useAlive } from '../../hooks/useAlive';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { haptic } from '../../plugins/android/ui';
import { buildTaskChange, TaskChange } from './taskContent';
import { LoadedTask, loadTask, taskStateOf } from './taskEvents';
import type { TaskState } from './taskState';
import { getTaskTracker } from './TaskTracker';
import { taskChangeWords } from './taskWords';
import { watchTasks } from './taskUpdates';

const TASK_QUERY = 'rimpo-task';

export const taskQuery = (mx: MatrixClient, room: Room, eventId: string) => ({
  queryKey: [TASK_QUERY, room.roomId, eventId],
  queryFn: () => loadTask(mx, room, eventId),
  // What changes later arrives over sync; `forgetTasks` covers what sync leaves out.
  staleTime: Infinity,
});

/** Reads a room's tasks from the server again, after a deletion or a gap in its timeline. */
export const forgetTasks = (client: QueryClient, roomId: string) =>
  client.invalidateQueries({ queryKey: [TASK_QUERY, roomId] });

/** Renders again when something may have changed a task: one of them, or any. */
export const useTaskUpdates = (eventId?: string): void => {
  const mx = useMatrixClient();
  const [, update] = useReducer((count: number) => count + 1, 0);
  useEffect(
    () =>
      watchTasks(mx, (taskId) => {
        if (!eventId || taskId === eventId) update();
      }),
    [mx, eventId]
  );
};

/** A change the SDK gave up sending would stay in the room as a message to send again. */
const dropUnsent = (mx: MatrixClient, room: Room, taskId: string) =>
  room.relations
    .getChildEventsForEvent(taskId, RelationType.Reference, 'm.room.message')
    ?.getRelations()
    .filter((event) => event.status === EventStatus.NOT_SENT)
    .forEach((event) => mx.cancelPendingEvent(event));

/** Sends a change, and shows it from then on even where the room's timeline doesn't hold it. */
export const useSendTaskChange = () => {
  const mx = useMatrixClient();
  const client = useQueryClient();
  const { t, i18n } = useTranslation();
  return useCallback(
    async (room: Room, taskId: string, title: string, change: TaskChange) => {
      const me = mx.getSafeUserId();
      const words = taskChangeWords(t, i18n.language, room, title, change);
      const content = buildTaskChange(taskId, change, words, me);
      let sentId: string;
      try {
        sentId = (await mx.sendMessage(room.roomId, content as never)).event_id;
      } catch (error) {
        dropUnsent(mx, room, taskId);
        throw error;
      }
      client.setQueryData<LoadedTask>(taskQuery(mx, room, taskId).queryKey, (loaded) => {
        if (!loaded) return loaded;
        const last = Math.max(0, ...loaded.changes.map((event) => event.getTs()));
        const sent = new MatrixEvent({
          type: 'm.room.message',
          room_id: room.roomId,
          event_id: sentId,
          sender: me,
          // The server's own time replaces this one when the event comes back.
          origin_server_ts: Math.max(Date.now(), last + 1),
          content,
        });
        return { ...loaded, changes: [...loaded.changes, sent] };
      });
      if (change.done !== undefined || change.owner) getTaskTracker(mx)?.refresh(room, taskId);
    },
    [mx, client, t, i18n]
  );
};

/** Marks one task done or open, showing it at once and taking it back if that fails. */
export const useToggleTask = (room: Room, taskId: string, state: TaskState | undefined) => {
  const alive = useAlive();
  const send = useSendTaskChange();
  const [wanted, setWanted] = useState<boolean>();
  const [failed, setFailed] = useState(false);

  /** Tells whether it worked. */
  const toggle = async (): Promise<boolean> => {
    if (!state || wanted !== undefined) return false;
    const done = !state.done;
    haptic(done ? 'confirm' : 'tick');
    setFailed(false);
    setWanted(done);
    try {
      await send(room, taskId, state.title, { done });
      return true;
    } catch {
      if (alive()) setFailed(true);
      return false;
    } finally {
      if (alive()) setWanted(undefined);
    }
  };
  return { done: wanted ?? state?.done ?? false, toggle, failed };
};

/** Where the task in a message stands, kept up to date. */
export const useTask = (room: Room, event: MatrixEvent) => {
  const mx = useMatrixClient();
  const id = event.getId() ?? '';
  useTaskUpdates(id);
  // A task that is being sent has a temporary ID and nothing to ask about.
  const sent = event.status === null && id.startsWith('$');
  const { data, isPending } = useQuery({ ...taskQuery(mx, room, id), enabled: sent });
  return {
    state: taskStateOf(room, event, data?.changes),
    /** What the server knows is in, or can't be had. */
    ready: sent && !isPending,
  };
};
