import React from 'react';
import { Icon } from 'folds';
import { useAtomValue, useSetAtom } from 'jotai';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { mDirectAtom } from '../../state/mDirectList';
import { haptic } from '../../plugins/android/ui';
import { Membership } from '../../../types/matrix/room';
import { remindMessageAtom } from '../reminders/reminderAtoms';
import type { Reminder } from '../reminders/reminderList';
import { useChangeReminder, useReminderWhen } from '../reminders/useReminders';
import type { MentionKind, OpenedMessage } from './data';
import { ActivityRow, RowContent } from './ActivityRow';
import { useReminderMessage } from './useReminderMessage';
import * as css from './activity.css';

type ReminderRowProps = {
  reminder: Reminder;
  /** Still to come: it is changed from its button, and asks for nothing yet. */
  upcoming?: boolean;
  now: number;
  selected?: boolean;
  onOpen: (message: OpenedMessage, kind: MentionKind) => void;
};

type ReminderAnswerProps = { reminder: Reminder; upcoming?: boolean; gone?: boolean };

/** What to do with it, under the row: Done and Postpone once due, or Remove when it can't be read. */
function ReminderAnswer({ reminder, upcoming, gone }: ReminderAnswerProps) {
  const { t } = useTranslation();
  const remind = useSetAtom(remindMessageAtom);
  const { change, busy, error } = useChangeReminder();
  const end = () => {
    if (busy) return;
    haptic('tick');
    change({ type: 'remove', reminder });
  };
  return (
    <div className={css.answer}>
      {error && (
        <span role="alert" className={css.error}>
          {error}
        </span>
      )}
      <div className={css.actions}>
        <button type="button" className={css.quietButton} aria-disabled={busy} onClick={end}>
          {t(upcoming ? 'Reminders.remove' : 'Reminders.done')}
        </button>
        {!gone && (
          <button type="button" className={css.quietButton} onClick={() => remind(reminder)}>
            {t('Reminders.postpone')}
          </button>
        )}
      </div>
    </div>
  );
}

/** Its message was deleted, or its room left: there is nothing to open. */
function GoneReminderRow({
  reminder,
  upcoming,
  now,
}: Pick<ReminderRowProps, 'reminder' | 'upcoming' | 'now'>) {
  const { t } = useTranslation();
  const when = useReminderWhen();
  return (
    <div className={css.row}>
      <div className={css.rowMain}>
        <RowContent
          avatar={{ userId: reminder.event_id }}
          contextIcon={Icons.Alarm}
          context={t('Reminders.reminder')}
          ts={reminder.due_ts}
          when={upcoming ? when(reminder.due_ts, now) : undefined}
          now={now}
          person={t('Room.saved.unavailable')}
          text={t('Room.saved.unavailable_text')}
          unread={!upcoming}
          attention
        />
      </div>
      <ReminderAnswer reminder={reminder} upcoming={upcoming} gone />
    </div>
  );
}

function MessageReminderRow({
  room,
  reminder,
  upcoming,
  now,
  selected,
  onOpen,
}: ReminderRowProps & { room: Room }) {
  const { t } = useTranslation();
  const direct = useAtomValue(mDirectAtom).has(room.roomId);
  const remind = useSetAtom(remindMessageAtom);
  const when = useReminderWhen();
  const { message, threadRootId } = useReminderMessage(room, reminder.event_id);
  const { event_id: eventId, due_ts: due } = reminder;
  if (message && !message.available) {
    return <GoneReminderRow reminder={reminder} upcoming={upcoming} now={now} />;
  }

  const open = () =>
    onOpen(
      { room_id: room.roomId, event: { event_id: eventId } },
      threadRootId && threadRootId !== eventId
        ? { kind: 'thread', threadRootId }
        : { kind: 'mention' }
    );

  return (
    <ActivityRow
      avatar={{ userId: message?.senderId ?? eventId, src: message?.avatarUrl }}
      contextIcon={Icons.Alarm}
      context={direct ? t('Reminders.reminder') : t('Reminders.in_room', { room: room.name })}
      ts={due}
      when={upcoming ? when(due, now) : undefined}
      now={now}
      person={message?.sender ?? room.name}
      text={message?.text ?? t('Room.info.loading')}
      unread={!upcoming}
      attention
      selected={selected}
      onOpen={open}
      action={
        upcoming && (
          <button
            type="button"
            className={css.rowAction}
            aria-label={t('Reminders.change')}
            title={t('Reminders.change')}
            onClick={() => remind(reminder)}
          >
            <Icon src={Icons.Pencil} size="200" />
          </button>
        )
      }
      answer={!upcoming && <ReminderAnswer reminder={reminder} />}
    />
  );
}

/** A message you asked to be reminded of: due, or still to come. */
export function ReminderRow({ reminder, upcoming, now, selected, onOpen }: ReminderRowProps) {
  const mx = useMatrixClient();
  const room = mx.getRoom(reminder.room_id);
  return (
    <div data-reminder={upcoming ? 'upcoming' : 'due'}>
      {room?.getMyMembership() === Membership.Join ? (
        <MessageReminderRow
          room={room}
          reminder={reminder}
          upcoming={upcoming}
          now={now}
          selected={selected}
          onOpen={onOpen}
        />
      ) : (
        <GoneReminderRow reminder={reminder} upcoming={upcoming} now={now} />
      )}
    </div>
  );
}
