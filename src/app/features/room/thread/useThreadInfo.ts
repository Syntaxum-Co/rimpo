import { useEffect, useState } from 'react';
import { MatrixEvent, Room, Thread, ThreadEvent } from 'matrix-js-sdk';

export type ThreadInfo = {
  replyCount: number;
  lastReply: MatrixEvent | null;
  /** Most recent repliers first, without duplicates. */
  participants: string[];
};

const getThreadInfo = (thread: Thread): ThreadInfo => {
  const lastReply = thread.replyToEvent ?? thread.lastReply() ?? null;
  const senders = thread.events
    .filter((evt) => evt.getId() !== thread.id)
    .map((evt) => evt.getSender())
    .reverse();
  const lastSender = lastReply?.getSender();
  if (lastSender) senders.unshift(lastSender);
  const participants = senders.filter(
    (sender, index): sender is string => !!sender && senders.indexOf(sender) === index
  );
  return { replyCount: thread.length, lastReply, participants };
};

/** Follows a thread's reply count, latest reply and participants through SDK events. */
export const useThreadInfo = (thread: Thread): ThreadInfo => {
  const [info, setInfo] = useState(() => getThreadInfo(thread));

  useEffect(() => {
    const update = () => setInfo(getThreadInfo(thread));
    update();
    thread.on(ThreadEvent.Update, update);
    thread.on(ThreadEvent.NewReply, update);
    return () => {
      thread.removeListener(ThreadEvent.Update, update);
      thread.removeListener(ThreadEvent.NewReply, update);
    };
  }, [thread]);

  return info;
};

/** The room's thread for a root event, kept current as the SDK discovers new threads. */
export const useRoomThread = (room: Room, rootId: string | undefined): Thread | undefined => {
  const [thread, setThread] = useState(() =>
    rootId ? room.getThread(rootId) ?? undefined : undefined
  );

  useEffect(() => {
    if (!rootId) {
      setThread(undefined);
      return undefined;
    }
    setThread(room.getThread(rootId) ?? undefined);
    const handleNew = (newThread: Thread) => {
      if (newThread.id === rootId) setThread(newThread);
    };
    room.on(ThreadEvent.New, handleNew);
    return () => {
      room.removeListener(ThreadEvent.New, handleNew);
    };
  }, [room, rootId]);

  return thread;
};
