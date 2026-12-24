import React, { ReactNode, useState } from 'react';
import classNames from 'classnames';
import { useSetAtom, useStore } from 'jotai';
import { Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useAlive } from '../../hooks/useAlive';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import type { CalendarEvent } from '../calendar/calendarApi';
import { EventDetails } from '../calendar/EventDetails';
import { scheduledMessagesAtom } from '../room/scheduled/scheduledState';
import { cancelScheduled } from '../room/scheduled/scheduler';
import { remindersAtom, remindMessageAtom } from '../reminders/reminderAtoms';
import { findReminder } from '../reminders/reminderList';
import { useChangeReminder } from '../reminders/useReminders';
import { useDayLayers, useDayToast } from './layerState';
import { useAppointments, useSlots } from './useDayChanges';
import { meetingLink, useOpenConversation } from './useOpenEvent';
import * as css from './Day.css';

type ActionProps = {
  icon: IconSrc;
  critical?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
};
function Action({ icon, critical, disabled, onClick, children }: ActionProps) {
  return (
    <button
      type="button"
      className={classNames(css.Choice, critical && css.ChoiceCritical)}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size="200" src={icon} />
      <span className={css.ChoiceName}>{children}</span>
    </button>
  );
}

/** Something of the day: all that is known of it, and what can be done. */
export function EventActions({ event }: { event: CalendarEvent }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const store = useStore();
  const alive = useAlive();
  const { push, close } = useDayLayers();
  const toast = useDayToast();
  const { save, remove } = useAppointments();
  const { reserve, release } = useSlots();
  const { change } = useChangeReminder();
  const remind = useSetAtom(remindMessageAtom);
  const openConversation = useOpenConversation()(event);
  const [busy, setBusy] = useState(false);
  const { own } = event;
  const start = event.start ? Date.parse(event.start) : 0;
  const end = event.end ? Date.parse(event.end) : 0;
  const link = meetingLink(event);

  const failed = () => toast(t('Day.failed'));
  /** For what is gone from the screen at once, and comes back if the server refuses. */
  const drop = (work: Promise<unknown>, said: string, undo: () => Promise<unknown>) => {
    close();
    toast(said, () => {
      undo().catch(failed);
    });
    work.catch(failed);
  };

  return (
    <>
      <EventDetails event={event} />
      {link && (
        <a className={css.Choice} href={link} target="_blank" rel="noreferrer noopener">
          <Icon size="200" src={Icons.VideoCamera} />
          <span className={css.ChoiceName}>{t('Day.join')}</span>
        </a>
      )}
      {openConversation && (
        <Action
          icon={Icons.MessageCircle}
          onClick={() => {
            close();
            openConversation();
          }}
        >
          {t('Day.open_conversation')}
        </Action>
      )}
      {own?.kind === 'appointment' && (
        <>
          <Action
            icon={Icons.Pencil}
            onClick={() =>
              push({
                kind: 'appointment',
                draft: { ref: own.ref, title: event.title, room: own.room, start, end },
              })
            }
          >
            {t('Day.appointment.edit')}
          </Action>
          <Action
            icon={Icons.Delete}
            critical
            onClick={() =>
              drop(remove(own.ref), t('Day.appointment.deleted'), async () => {
                await (
                  await save({ title: event.title, room: own.room }, start, end)
                ).listed;
              })
            }
          >
            {t('Day.appointment.delete')}
          </Action>
        </>
      )}
      {own?.kind === 'slot' && (
        <>
          <Action icon={Icons.Tasks} onClick={() => push({ kind: 'task', task: own.ref })}>
            {t('Day.task.open')}
          </Action>
          <Action
            icon={Icons.Cross}
            critical
            onClick={() =>
              drop(release(own.ref), t('Day.slot.released'), () => reserve(own.ref, start, end))
            }
          >
            {t('Day.slot.release')}
          </Action>
        </>
      )}
      {own?.kind === 'reminder' && (
        <>
          <Action
            icon={Icons.RecentClock}
            onClick={() => {
              close();
              remind(own.ref);
            }}
          >
            {t('Reminders.change')}
          </Action>
          <Action
            icon={Icons.Delete}
            critical
            disabled={busy}
            onClick={async () => {
              const reminder = findReminder(store.get(remindersAtom), own.ref);
              if (!reminder) {
                close();
                return;
              }
              setBusy(true);
              const removed = await change({ type: 'remove', reminder });
              if (alive()) setBusy(false);
              if (!removed) {
                toast(t('Reminders.failed'));
                return;
              }
              close();
              toast(t('Day.reminder_removed'), () => {
                change({ type: 'set', reminder });
              });
            }}
          >
            {t('Reminders.remove')}
          </Action>
        </>
      )}
      {own?.kind === 'scheduled' && (
        <Action
          icon={Icons.Delete}
          critical
          disabled={busy}
          onClick={async () => {
            const message = store
              .get(scheduledMessagesAtom)
              .find(({ delayId }) => delayId === own.id);
            setBusy(true);
            try {
              if (message) await cancelScheduled(mx, store, message);
              close();
              toast(t('Day.scheduled_cancelled'));
            } catch {
              failed();
            } finally {
              if (alive()) setBusy(false);
            }
          }}
        >
          {t('Room.schedule.delete')}
        </Action>
      )}
    </>
  );
}
