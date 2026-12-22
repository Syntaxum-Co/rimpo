import { useMemo } from 'react';
import { useAtomValue } from 'jotai';
import { isForThread, ScheduledMessage, StoppedMessage } from './scheduledList';
import { replacingAtom, scheduledMessagesAtom, stoppedMessagesAtom } from './scheduledState';

/** What waits to be sent in a room, its threads included, or in one thread. */
export const useScheduledMessages = (roomId: string, threadRootId?: string): ScheduledMessage[] => {
  const items = useAtomValue(scheduledMessagesAtom);
  return useMemo(
    () =>
      items.filter(
        (item) => item.roomId === roomId && (!threadRootId || isForThread(item, threadRootId))
      ),
    [items, roomId, threadRootId]
  );
};

/** Texts of a room that are certainly not scheduled any more and were not sent. */
export const useStoppedMessages = (roomId: string, threadRootId?: string): StoppedMessage[] => {
  const items = useAtomValue(stoppedMessagesAtom);
  const replacing = useAtomValue(replacingAtom);
  return useMemo(
    () =>
      items.filter(
        (item) =>
          item.roomId === roomId &&
          !!item.settled &&
          !replacing.has(item.id) &&
          (!threadRootId || isForThread(item, threadRootId))
      ),
    [items, replacing, roomId, threadRootId]
  );
};
