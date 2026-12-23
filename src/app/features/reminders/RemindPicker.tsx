import React, { useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import { haptic } from '../../plugins/android/ui';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { hasAndroidBackground, useAndroidBackground } from '../../plugins/android/background';
import { notificationPermission } from '../../utils/dom';
import { timeHourMinute } from '../../utils/time';
import { Reminder, ReminderTarget } from './reminderList';
import { DateTimePicker } from '../../components/date-time-choice';
import { nextFullHour, reminderDate, reminderPresets } from './reminderTimes';
import { useChangeReminder, useReminder, useReminderWhen } from './useReminders';
import * as css from './RemindPicker.css';

/** Whether this device shows notifications at all, by the app's setting and the system's. */
const useNotifies = (): boolean => {
  const [showNotifications] = useSetting(settingsAtom, 'showNotifications');
  const { state } = useAndroidBackground();
  const allowed = hasAndroidBackground()
    ? state?.allowed !== false
    : notificationPermission('granted');
  return showNotifications && allowed;
};

type RemindPickerProps = { target: ReminderTarget; touch?: boolean; onDone: () => void };

/** When to be reminded of a message; one tap sets it. Changes or ends the one it has. */
export function RemindPicker({ target, touch, onDone }: RemindPickerProps) {
  const { t, i18n } = useTranslation();
  const now = useMinuteNow();
  const when = useReminderWhen();
  const notifies = useNotifies();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  const reminder = useReminder(target.room_id, target.event_id);
  let hint = t('Reminders.notifications_off');
  if (notifies) {
    hint = hasAndroidBackground() ? t('Reminders.while_closed') : t('Reminders.while_open');
  }
  const { change, busy, error } = useChangeReminder();
  const [custom, setCustom] = useState(false);
  const due = !!reminder && reminder.due_ts <= now;

  const run = async (type: 'set' | 'remove', next: Reminder) => {
    if (busy) return;
    haptic('tick');
    if (await change({ type, reminder: next })) onDone();
  };
  const set = (ts: number) =>
    run('set', { ...target, due_ts: ts, created_ts: reminder?.created_ts ?? Date.now() });

  if (custom) {
    return (
      <div className={classNames(css.root, touch && css.touch)}>
        <div className={css.picker}>
          <DateTimePicker
            initial={reminder && !due ? reminder.due_ts : nextFullHour(now)}
            busy={busy}
            confirmLabel={(time) =>
              `${reminder ? t('Phone.settings.save') : t('Reminders.set')} · ${time}`
            }
            onChoose={set}
            onBack={() => setCustom(false)}
          />
          {error && (
            <p role="alert" className={css.pickerError}>
              {error}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={classNames(css.root, touch && css.touch)}>
      <p className={css.intro}>
        {reminder && !due && (
          <span className={css.current}>
            {t('Reminders.set_for', { when: when(reminder.due_ts, now) })}
          </span>
        )}
        {hint}
      </p>
      {reminderPresets(now).map(({ key, ts }) => (
        <button
          key={key}
          type="button"
          className={css.row}
          aria-disabled={busy}
          onClick={() => set(key === 'in_hour' ? Date.now() + ts - now : ts)}
        >
          <span className={css.rowLabel}>{t(`Reminders.${key}`)}</span>
          <span className={css.rowTime}>
            {key === 'monday'
              ? t('Reminders.when', {
                  day: reminderDate(ts, now, i18n.language),
                  time: timeHourMinute(ts, hour24Clock),
                })
              : timeHourMinute(ts, hour24Clock)}
          </span>
        </button>
      ))}
      <button type="button" className={css.row} onClick={() => setCustom(true)}>
        <span className={css.rowLabel}>{t('Reminders.pick')}</span>
        <Icon src={Icons.ChevronRight} size="100" />
      </button>
      {reminder && (
        <div className={css.last}>
          <button
            type="button"
            className={classNames(css.row, !due && css.critical)}
            aria-disabled={busy}
            onClick={() => run('remove', reminder)}
          >
            <span className={css.rowLabel}>
              {t(due ? 'Reminders.mark_done' : 'Reminders.remove')}
            </span>
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className={classNames(css.summary, css.error)}>
          {error}
        </p>
      )}
    </div>
  );
}
