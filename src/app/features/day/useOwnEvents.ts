import { useMemo } from 'react';
import { useAtomValue } from 'jotai';
import { useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MatrixClient, MatrixError, Room } from 'matrix-js-sdk';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { mDirectAtom } from '../../state/mDirectList';
import { messagePreviewText } from '../../utils/previewText';
import { getMemberDisplayName } from '../../utils/room';
import { getMxIdLocalPart } from '../../utils/matrix';
import type { CalendarEvent } from '../calendar/calendarApi';
import { remindersAtom } from '../reminders/reminderAtoms';
import { scheduledMessagesAtom } from '../room/scheduled/scheduledState';
import type { CalendarDate } from '../tasks/taskContent';
import { addDays, dayStartOf } from '../tasks/taskDates';
import { taskStateOf } from '../tasks/taskEvents';
import { taskQuery, useTaskUpdates } from '../tasks/useTask';
import { APPOINTMENTS, EventRef, TASK_SLOTS } from './accountList';
import { readAppointment } from './appointment';
import type { OwnEvent } from './ownEvent';
import { useAccountList } from './useAccountList';
import { personalQuery } from './useNotePages';

type MessageText = { text: string; sender: string; threadRootId?: string } | null;

/** What a message says, for a reminder's row. `null` when it is gone. */
const loadText = async (mx: MatrixClient, room: Room, ref: EventRef): Promise<MessageText> => {
  let event = room.findEventById(ref.event_id);
  if (!event) {
    try {
      event = mx.getEventMapper()(await mx.fetchRoomEvent(ref.room_id, ref.event_id));
    } catch (error) {
      const code = error instanceof MatrixError ? error.errcode : undefined;
      if (code === 'M_NOT_FOUND' || code === 'M_FORBIDDEN') return null;
      throw error;
    }
  }
  if (event.isRedacted()) return null;
  await mx.decryptEventIfNeeded(event);
  const sender = event.getSender() ?? '';
  return {
    text: (!event.isDecryptionFailure() && messagePreviewText(event.getContent())) || '',
    sender: getMemberDisplayName(room, sender) ?? getMxIdLocalPart(sender) ?? sender,
    threadRootId: event.threadRootId,
  };
};

const ownEvent = (
  own: OwnEvent,
  title: string,
  place: string,
  start: number,
  end: number
): CalendarEvent => ({
  own,
  title,
  place,
  free: false,
  tentative: false,
  start: new Date(start).toISOString(),
  end: new Date(end).toISOString(),
});

/** Appointments, reserved time, reminders and scheduled messages on some days. */
export const useOwnEvents = (first: CalendarDate, last: CalendarDate): CalendarEvent[] => {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const directs = useAtomValue(mDirectAtom);
  const from = dayStartOf(first);
  const to = dayStartOf(addDays(last, 1));
  const inside = (start: number, end: number) => start < to && Math.max(end, start + 1) > from;

  const place = (room: Room | null) => {
    if (!room) return '';
    return directs.has(room.roomId) ? room.name : `#${room.name}`;
  };
  const joined = (roomId: string): Room | undefined => {
    const room = mx.getRoom(roomId);
    return room?.getMyMembership() === 'join' ? room : undefined;
  };

  const appointments = useAccountList(APPOINTMENTS).filter((each) =>
    inside(each.start_ts, each.end_ts)
  );
  const appointmentAnswers = useQueries({
    queries: appointments.map((ref) => personalQuery(mx, ref)),
  });

  useTaskUpdates();
  const slots = useAccountList(TASK_SLOTS).flatMap((slot) => {
    const room = joined(slot.room_id);
    return room && inside(slot.start_ts, slot.end_ts) ? [{ slot, room }] : [];
  });
  const slotAnswers = useQueries({
    queries: slots.map(({ slot, room }) => taskQuery(mx, room, slot.event_id)),
  });

  const reminders = useAtomValue(remindersAtom).flatMap((reminder) => {
    const room = joined(reminder.room_id);
    return room && inside(reminder.due_ts, reminder.due_ts) ? [{ reminder, room }] : [];
  });
  const reminderAnswers = useQueries({
    queries: reminders.map(({ reminder, room }) => ({
      queryKey: ['rimpo-day-reminder', reminder.room_id, reminder.event_id],
      queryFn: () => loadText(mx, room, reminder),
      staleTime: 5 * 60_000,
    })),
  });

  const scheduled = useAtomValue(scheduledMessagesAtom).filter(({ sendAt }) =>
    inside(sendAt, sendAt)
  );

  const events = [
    ...appointments.flatMap((each, index): CalendarEvent[] => {
      const data = appointmentAnswers[index]?.data;
      if (data?.state === 'gone') return [];
      const { message } = data ?? {};
      // Another app that changes the message drops what this one reads; the first text stays.
      const found =
        message && (readAppointment(message.content) ?? readAppointment(message.original));
      const ref = { room_id: each.room_id, event_id: each.event_id };
      return [
        ownEvent(
          { kind: 'appointment', ref, ...(found?.room && { room: found.room }) },
          // Without its key it can't be read here, but the time is still taken.
          found?.title ?? t(data ? 'Day.appointment.unreadable' : 'Day.create.appointment'),
          place(found?.room ? mx.getRoom(found.room) : null),
          each.start_ts,
          each.end_ts
        ),
      ];
    }),
    ...slots.flatMap(({ slot, room }, index): CalendarEvent[] => {
      const data = slotAnswers[index]?.data;
      const state = data?.event && !data.locked && taskStateOf(room, data.event, data.changes);
      // Deleted, or no longer a task.
      if (data && !data.locked && !state) return [];
      return [
        ownEvent(
          {
            kind: 'slot',
            ref: { room_id: slot.room_id, event_id: slot.event_id },
            done: !!state && state.done,
          },
          (state && state.title) || t('Tasks.task'),
          t('Day.slot.for_task'),
          slot.start_ts,
          slot.end_ts
        ),
      ];
    }),
    ...reminders.flatMap(({ reminder, room }, index): CalendarEvent[] => {
      const data = reminderAnswers[index]?.data;
      if (data === null) return [];
      return [
        ownEvent(
          {
            kind: 'reminder',
            ref: { room_id: reminder.room_id, event_id: reminder.event_id },
            threadRootId: data?.threadRootId,
          },
          data?.text || t('Reminders.reminder'),
          data
            ? t('Day.reminder_from', { name: data.sender, place: place(room) })
            : t('Reminders.in_room', { room: place(room) }),
          reminder.due_ts,
          reminder.due_ts
        ),
      ];
    }),
    ...scheduled.map((message) =>
      ownEvent(
        { kind: 'scheduled', roomId: message.roomId, id: message.delayId },
        messagePreviewText(message.content) || t('Day.scheduled'),
        t('Day.scheduled_for', { place: place(mx.getRoom(message.roomId)) }),
        message.sendAt,
        message.sendAt
      )
    ),
  ];
  // The same list while it says the same, so views don't lay the day out again every minute.
  const key = JSON.stringify(events);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => events, [key]);
};
