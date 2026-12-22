import React from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import { useReminder, useReminderWhen } from './useReminders';
import * as css from './MessageReminder.css';

function ReminderLine({ due }: { due: number }) {
  const { t } = useTranslation();
  const now = useMinuteNow();
  const when = useReminderWhen();
  return (
    <span className={css.line} data-message-reminder>
      <Icon src={Icons.Alarm} size="50" />
      {t('Reminders.on_message', { when: when(due, now) })}
    </span>
  );
}

/** Under a message with a reminder of yours: when it is due. Only you see it. */
export function MessageReminder({ roomId, eventId }: { roomId: string; eventId: string }) {
  const reminder = useReminder(roomId, eventId);
  return reminder ? <ReminderLine due={reminder.due_ts} /> : null;
}
