import { useEffect, useState } from 'react';
import { Room, ThreadEvent } from 'matrix-js-sdk';

// Rooms opened in passing do not ask the server for their threads.
const FETCH_DELAY_MS = 1500;

/** How many threads the room has, as far as the server's first page of them tells. */
export const useRoomThreadCount = (room: Room): number => {
  const [count, setCount] = useState(() => room.getThreads().length);

  useEffect(() => {
    let alive = true;
    const update = () => alive && setCount(room.getThreads().length);
    update();
    room.on(ThreadEvent.New, update);
    room.on(ThreadEvent.Delete, update);
    const timer = window.setTimeout(() => {
      room
        .fetchRoomThreads()
        .catch(() => undefined)
        .finally(update);
    }, FETCH_DELAY_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      room.removeListener(ThreadEvent.New, update);
      room.removeListener(ThreadEvent.Delete, update);
    };
  }, [room]);

  return count;
};
