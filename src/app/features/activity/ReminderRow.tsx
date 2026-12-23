import React from 'react';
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
import { useChangeReminder } from '../reminders/useReminders';
import type { MentionKind, OpenedMessage } from './data';
import { ActivityRow, RowContent } from './ActivityRow';
import { useReminderMessage } from './useReminderMessage';
import * as css from './activity.css';

type ReminderRowProps = {
  reminder: Reminder;
  now: number;
  selected?: boolean;
  onOpen: (message: OpenedMessage, kind: MentionKind) => void;
};

type ReminderAnswerProps = { reminder: Reminder; gone?: boolean };

/** What to do with it, under the row: Done, and Postpone unless its message is gone. */
function ReminderAnswer({ reminder, gone }: ReminderAnswerProps) {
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
          {t('Reminders.done')}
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
function GoneReminderRow({ reminder, now }: Pick<ReminderRowProps, 'reminder' | 'now'>) {
  const { t } = useTranslation();
  return (
    <div className={css.row}>
      <div className={css.rowMain}>
        <RowContent
          contextIcon={Icons.Alarm}
          context={t('Reminders.reminder')}
          ts={reminder.due_ts}
          now={now}
          person={t('Room.saved.unavailable')}
          text={t('Room.saved.unavailable_text')}
          unread
          attention
        />
      </div>
      <ReminderAnswer reminder={reminder} gone />
    </div>
  );
}

function MessageReminderRow({
  room,
  reminder,
  now,
  selected,
  onOpen,
}: ReminderRowProps & { room: Room }) {
  const { t } = useTranslation();
  const direct = useAtomValue(mDirectAtom).has(room.roomId);
  const { message, threadRootId } = useReminderMessage(room, reminder.event_id);
  const { event_id: eventId, due_ts: due } = reminder;
  if (message && !message.available) {
    return <GoneReminderRow reminder={reminder} now={now} />;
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
      now={now}
      person={message?.sender ?? room.name}
      text={message?.text ?? t('Room.info.loading')}
      unread
      attention
      selected={selected}
      onOpen={open}
      answer={<ReminderAnswer reminder={reminder} />}
    />
  );
}

/** A message you asked to be reminded of, now due. Those to come are in My day. */
export function ReminderRow({ reminder, now, selected, onOpen }: ReminderRowProps) {
  const mx = useMatrixClient();
  const room = mx.getRoom(reminder.room_id);
  return (
    <div data-reminder="due">
      {room?.getMyMembership() === Membership.Join ? (
        <MessageReminderRow
          room={room}
          reminder={reminder}
          now={now}
          selected={selected}
          onOpen={onOpen}
        />
      ) : (
        <GoneReminderRow reminder={reminder} now={now} />
      )}
    </div>
  );
}
