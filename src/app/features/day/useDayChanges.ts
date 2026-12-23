import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { Room } from 'matrix-js-sdk';
import { useAtomValue } from 'jotai';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { mDirectAtom } from '../../state/mDirectList';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { openNotesRoom } from '../notes/notesRoom';
import type { Task } from '../tasks/taskContent';
import { useCreateTask } from '../tasks/useCreateTask';
import {
  APPOINTMENTS,
  EventRef,
  parseList,
  TASK_SLOTS,
  TimedRef,
  writeList,
  AccountListError,
} from './accountList';
import { Appointment, appointmentContent } from './appointment';
import { editContent } from './noteDoc';
import { changePersonal, createPersonal } from './personalMessages';

/** Time kept for tasks. A task has one slot at a time. */
export const useSlots = () => {
  const mx = useMatrixClient();
  const reserve = useCallback(
    ({ room_id: roomId, event_id: eventId }: EventRef, start: number, end: number) =>
      writeList(mx, TASK_SLOTS, {
        set: { room_id: roomId, event_id: eventId, start_ts: start, end_ts: end },
      }),
    [mx]
  );
  const release = useCallback((ref: EventRef) => writeList(mx, TASK_SLOTS, { remove: ref }), [mx]);
  return { reserve, release };
};

/** Makes, changes and deletes the person's own appointments. */
export const useAppointments = () => {
  const mx = useMatrixClient();
  const client = useQueryClient();
  const { t, i18n } = useTranslation();
  const directs = useAtomValue(mDirectAtom);
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');

  const save = useCallback(
    async (what: Appointment, start: number, end: number, known?: EventRef): Promise<EventRef> => {
      const room = what.room ? mx.getRoom(what.room) : null;
      const day = new Intl.DateTimeFormat(i18n.language, {
        dateStyle: 'long',
        timeStyle: 'short',
        hourCycle: hour24Clock ? 'h23' : 'h12',
      }) as Intl.DateTimeFormat & { formatRange: (from: number, to: number) => string };
      const content = appointmentContent(what, [
        t('Day.appointment.body', { title: what.title }),
        day.formatRange(start, end),
        ...(room ? [directs.has(room.roomId) ? room.name : `#${room.name}`] : []),
      ]);
      let ref = known;
      if (ref) {
        await changePersonal(
          mx,
          client,
          ref,
          editContent(ref.event_id, content, what.title),
          content
        );
      } else {
        const stored = mx.getAccountData(APPOINTMENTS.type as any)?.getContent();
        const now = Date.now();
        const ahead = parseList(APPOINTMENTS, stored).filter((each) => each.end_ts >= now);
        // Said before anything is written, not after.
        if (ahead.length >= APPOINTMENTS.max) throw new AccountListError('full');
        ref = await createPersonal(mx, client, await openNotesRoom(mx, t('Notes.title')), content);
      }
      const item: TimedRef = {
        room_id: ref.room_id,
        event_id: ref.event_id,
        start_ts: start,
        end_ts: end,
      };
      await writeList(mx, APPOINTMENTS, { set: item });
      return ref;
    },
    [mx, client, t, i18n.language, directs, hour24Clock]
  );

  const remove = useCallback(
    async (ref: EventRef) => {
      await writeList(mx, APPOINTMENTS, { remove: ref });
      await mx.redactEvent(ref.room_id, ref.event_id);
    },
    [mx]
  );
  return { save, remove };
};

/** Posts a task: in the room it names, or in Notes, where only the person sees it. */
export const useAddTask = () => {
  const mx = useMatrixClient();
  const { t } = useTranslation();
  const createTask = useCreateTask();
  return useCallback(
    async (
      task: Omit<Task, 'owner'>,
      roomId?: string
    ): Promise<{ room: Room; eventId: string }> => {
      const id = roomId ?? (await openNotesRoom(mx, t('Notes.title')));
      const room = mx.getRoom(id);
      if (!room) throw new Error('The room is not here');
      const sent = await createTask(room, { ...task, owner: mx.getSafeUserId() });
      return { room, eventId: sent.event_id };
    },
    [mx, t, createTask]
  );
};
