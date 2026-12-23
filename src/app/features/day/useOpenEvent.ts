import { useCallback } from 'react';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import type { CalendarEvent } from '../calendar/calendarApi';
import { useOpenReminder } from '../reminders/useOpenReminder';

/** The conversation something of the day belongs to, if there is one, and the way there. */
export const useOpenConversation = () => {
  const mx = useMatrixClient();
  const { navigateRoom } = useRoomNavigate();
  const openReminder = useOpenReminder();
  return useCallback(
    ({ own }: CalendarEvent): (() => void) | undefined => {
      if (!own) return undefined;
      if (own.kind === 'appointment') {
        const { room } = own;
        return room && mx.getRoom(room) ? () => navigateRoom(room) : undefined;
      }
      if (own.kind === 'scheduled') return () => navigateRoom(own.roomId);
      const { room_id: roomId, event_id: eventId } = own.ref;
      if (own.kind === 'slot') return () => navigateRoom(roomId, eventId);
      return () => openReminder(roomId, eventId, own.threadRootId);
    },
    [mx, navigateRoom, openReminder]
  );
};

/** The meeting's address, when its place is one. */
export const meetingLink = ({ own, place }: CalendarEvent): string | undefined => {
  if (own) return undefined;
  return place.match(/https:\/\/[^\s<>"]+/)?.[0];
};
