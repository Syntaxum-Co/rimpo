import { useEffect, useState } from 'react';
import { MatrixClient, Room, RoomEvent, Thread, ThreadEvent } from 'matrix-js-sdk';

/**
 * A thread is unread for us when we took part in it (started it or replied) and its latest
 * reply, written by someone else, is not covered by our thread read receipt yet.
 */
export const isThreadUnread = (mx: MatrixClient, thread: Thread): boolean => {
  const myUserId = mx.getUserId();
  if (!myUserId) return false;
  const participated =
    thread.hasCurrentUserParticipated || thread.rootEvent?.getSender() === myUserId;
  if (!participated) return false;
  const lastReply = thread.replyToEvent ?? thread.lastReply();
  const lastReplyId = lastReply?.getId();
  if (!lastReply || !lastReplyId || lastReply.getSender() === myUserId) return false;
  return !thread.hasUserReadEvent(myUserId, lastReplyId);
};

/** Keeps {@link isThreadUnread} current as replies and read receipts arrive. */
export const useThreadUnread = (mx: MatrixClient, room: Room, thread: Thread): boolean => {
  const [unread, setUnread] = useState(() => isThreadUnread(mx, thread));

  useEffect(() => {
    const update = () => setUnread(isThreadUnread(mx, thread));
    update();
    thread.on(ThreadEvent.Update, update);
    thread.on(ThreadEvent.NewReply, update);
    room.on(RoomEvent.Receipt, update);
    return () => {
      thread.removeListener(ThreadEvent.Update, update);
      thread.removeListener(ThreadEvent.NewReply, update);
      room.removeListener(RoomEvent.Receipt, update);
    };
  }, [mx, room, thread]);

  return unread;
};
