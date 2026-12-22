import { useEffect, useReducer } from 'react';
import {
  ClientEvent,
  EventType,
  MatrixEvent,
  MatrixEventEvent,
  Room,
  RoomEvent,
} from 'matrix-js-sdk';
import { useQueryClient } from '@tanstack/react-query';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useRoomEvent } from '../../hooks/useRoomEvent';
import { useMessageRow } from '../room/useMessageRow';

/** What a reminder's row shows of its message, following its decryption and its deletion. */
export const useReminderMessage = (room: Room, eventId: string) => {
  const mx = useMatrixClient();
  const queryClient = useQueryClient();
  const mEvent = useRoomEvent(room, eventId);
  const message = useMessageRow(room, eventId);
  const [, bump] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    mEvent?.on(MatrixEventEvent.Decrypted, bump);
    return () => {
      mEvent?.off(MatrixEventEvent.Decrypted, bump);
    };
  }, [mEvent]);

  useEffect(() => {
    const onTimeline = (event: MatrixEvent) => {
      if (event.getType() !== EventType.RoomRedaction) return;
      if (event.getRoomId() !== room.roomId) return;
      if ((event.event.redacts ?? event.getContent().redacts) !== eventId) return;
      // A message outside the loaded timeline is a copy the SDK doesn't redact: ask again.
      queryClient.invalidateQueries({ queryKey: [room.roomId, eventId] });
      bump();
    };
    mx.on(RoomEvent.Timeline, onTimeline);
    mx.on(ClientEvent.Room, bump);
    mx.on(RoomEvent.MyMembership, bump);
    return () => {
      mx.off(RoomEvent.Timeline, onTimeline);
      mx.off(ClientEvent.Room, bump);
      mx.off(RoomEvent.MyMembership, bump);
    };
  }, [mx, queryClient, room.roomId, eventId]);

  return { message, threadRootId: mEvent?.threadRootId };
};
