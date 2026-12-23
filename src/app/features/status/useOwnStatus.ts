import { useCallback, useEffect, useMemo, useState } from 'react';
import { MatrixClient, MatrixEvent, RoomStateEvent } from 'matrix-js-sdk';
import { StateEvent } from '../../../types/matrix/room';
import { useAccountData } from '../../hooks/useAccountData';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { addDays, calendarDay } from '../tasks/taskDates';
import { agendaDays, isNow } from '../calendar/agendaDays';
import type { CalendarEvent } from '../calendar/calendarApi';
import { useCalendarApi } from '../calendar/useCalendars';
import {
  isLiveMembership,
  OwnStatus,
  ownStatusContent,
  readOwnStatus,
  STATUS_EVENT,
} from './statusContent';

/** The status the person set, the same on all their devices, and changing it. */
export const useOwnStatus = (): [OwnStatus, (status: OwnStatus) => Promise<void>] => {
  const mx = useMatrixClient();
  const content = useAccountData(STATUS_EVENT)?.getContent();
  const status = useMemo(() => readOwnStatus(content), [content]);
  const save = useCallback(
    async (next: OwnStatus) => {
      await mx.setAccountData(STATUS_EVENT as any, ownStatusContent(next) as any);
    },
    [mx]
  );
  return [status, save];
};

const isInCall = (mx: MatrixClient, now: number): boolean => {
  const me = mx.getSafeUserId();
  return mx
    .getRooms()
    .some((room) =>
      room.currentState
        .getStateEvents(StateEvent.GroupCallMemberPrefix)
        .some(
          (event) =>
            event.getSender() === me && isLiveMembership(event.getContent(), event.getTs(), now)
        )
    );
};

/** Whether the person is in a call, on this device or another: all of them see the room say so. */
export const useInCall = (now: number): boolean => {
  const mx = useMatrixClient();
  const [inCall, setInCall] = useState(() => isInCall(mx, now));
  useEffect(() => {
    setInCall(isInCall(mx, now));
    const onState = (event: MatrixEvent) => {
      if (event.getType() !== StateEvent.GroupCallMemberPrefix) return;
      if (event.getSender() === mx.getSafeUserId()) setInCall(isInCall(mx, Date.now()));
    };
    mx.on(RoomStateEvent.Events, onState);
    return () => {
      mx.off(RoomStateEvent.Events, onState);
    };
  }, [mx, now]);
  return inCall;
};

/** Calendars change little within this time, and each reading asks Google or Microsoft. */
const READ_EVERY_MS = 10 * 60_000;

/** Whether an event of the person's calendars is on. Free, unconfirmed and whole days are not. */
export const useInEvent = (now: number, wanted: boolean): boolean => {
  const api = useCalendarApi();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  useEffect(() => {
    if (!api || !wanted) {
      setEvents([]);
      return undefined;
    }
    let request: AbortController | undefined;
    const read = async () => {
      request?.abort();
      const current = new AbortController();
      request = current;
      try {
        const calendars = await api.list(current.signal);
        if (!calendars.some(({ connected }) => connected)) {
          setEvents([]);
          return;
        }
        const today = calendarDay(Date.now());
        const answer = await api.events(agendaDays(today, addDays(today, 1)), current.signal);
        if (!current.signal.aborted) setEvents(answer.events);
      } catch {
        // The events known so far still say when they end.
      }
    };
    read();
    const timer = window.setInterval(read, READ_EVERY_MS);
    return () => {
      window.clearInterval(timer);
      request?.abort();
    };
  }, [api, wanted]);
  return useMemo(
    () =>
      events.some((event) => !!event.start && !event.free && !event.tentative && isNow(event, now)),
    [events, now]
  );
};
