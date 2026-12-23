import { useEffect } from 'react';
import { useSetAtom } from 'jotai';
import type { MatrixEvent, Room } from 'matrix-js-sdk';
import { missedSinceAtom } from './readingAtoms';

const MESSAGES = ['m.room.message', 'm.room.encrypted'];

/**
 * How many messages from others came after an event. Infinity when the event isn't loaded,
 * which means that there are more than this device has.
 */
export const countMissed = (
  events: MatrixEvent[],
  since: string,
  me: string | null | undefined
): number => {
  let count = 0;
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.getId() === since) return count;
    if (
      MESSAGES.includes(event.getType()) &&
      event.getSender() !== me &&
      !event.isRedacted() &&
      event.getRelation()?.rel_type !== 'm.replace'
    ) {
      count += 1;
    }
  }
  return Infinity;
};

export const missedInRoom = (room: Room, since: string): number =>
  countMissed(room.getLiveTimeline().getEvents(), since, room.client.getUserId());

/**
 * Keeps where the person was when the room showed something unread. The room marks itself as
 * read as soon as its end is on screen, which is when they would ask what they missed.
 */
export const useKeepMissedSince = (room: Room, readUpTo: string | undefined) => {
  const setMissedSince = useSetAtom(missedSinceAtom);
  useEffect(() => {
    if (!readUpTo || missedInRoom(room, readUpTo) === 0) return;
    setMissedSince((all) => ({ ...all, [room.roomId]: readUpTo }));
  }, [room, readUpTo, setMissedSince]);
};
