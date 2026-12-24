import { useCallback } from 'react';
import type { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { buildTask, Task } from './taskContent';
import { taskWords } from './taskWords';

/**
 * Posts a task in its room, as the person. `thread` is the root of the thread it belongs to.
 * `txnId` tells its local echo from others.
 */
export const useCreateTask = () => {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  return useCallback(
    (room: Room, task: Task, thread?: string, txnId?: string) => {
      const words = taskWords(t, i18n.language, room, task);
      return mx.sendMessage(
        room.roomId,
        null,
        buildTask(task, words, mx.getSafeUserId(), thread) as never,
        txnId
      );
    },
    [t, i18n.language, mx]
  );
};
