import React, { FormEvent, useId, useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMinuteNow } from '../../pages/client/phone/hooks/useMinuteNow';
import { haptic } from '../../plugins/android/ui';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { androidNotificationBridge } from '../../utils/androidNotifications';
import { notificationPermission } from '../../utils/dom';
import { timeHourMinute } from '../../utils/time';
import { Reminder, ReminderTarget } from './reminderList';
import { fromFields, nextFullHour, reminderDate, reminderPresets, toFields } from './reminderTimes';
import { useChangeReminder, useReminder, useReminderWhen } from './useReminders';
import * as css from './RemindPicker.css';

type CustomTimeProps = {
  initial: number;
  /** Whether the message already has a reminder. */
  changing: boolean;
  now: number;
  busy: boolean;
  error?: string;
  onSubmit: (ts: number) => void;
  onCancel: () => void;
};

/** A date and a time of one's own. The line under them says the result in words. */
function CustomTime({ initial, changing, now, busy, error, onSubmit, onCancel }: CustomTimeProps) {
  const { t } = useTranslation();
  const when = useReminderWhen();
  const id = useId();
  const [fields, setFields] = useState(() => toFields(initial));
  // A time can also pass while the form is open.
  const [refused, setRefused] = useState(false);
  const ts = fromFields(fields.date, fields.time);
  const past = ts !== undefined && (ts <= now || refused);
  const problem = past ? t('Reminders.past') : error;

  const edit = (part: Partial<typeof fields>) => {
    setRefused(false);
    setFields((old) => ({ ...old, ...part }));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy || ts === undefined) return;
    if (ts <= Date.now()) setRefused(true);
    else onSubmit(ts);
  };

  return (
    <form onSubmit={submit}>
      <div className={css.fields}>
        <div className={css.field}>
          <label htmlFor={`${id}-date`}>{t('Reminders.date')}</label>
          <input
            id={`${id}-date`}
            className={css.input}
            type="date"
            // Shown only where the web view has no date field of its own.
            placeholder="YYYY-MM-DD"
            min={toFields(now).date}
            max="9999-12-31"
            value={fields.date}
            aria-invalid={past || undefined}
            onChange={(event) => edit({ date: event.target.value })}
          />
        </div>
        <div className={classNames(css.field, css.timeField)}>
          <label htmlFor={`${id}-time`}>{t('Reminders.time')}</label>
          <input
            id={`${id}-time`}
            className={css.input}
            type="time"
            placeholder="HH:MM"
            value={fields.time}
            aria-invalid={past || undefined}
            onChange={(event) => edit({ time: event.target.value })}
          />
        </div>
      </div>
      <p
        className={classNames(css.summary, problem && css.error)}
        role={problem ? 'alert' : undefined}
      >
        {problem ?? (ts !== undefined && t('Reminders.set_for', { when: when(ts, now) }))}
      </p>
      <div className={css.actions}>
        <button type="button" className={css.cancel} onClick={onCancel}>
          {t('Phone.common.cancel')}
        </button>
        <button
          type="submit"
          className={css.submit}
          aria-disabled={busy || ts === undefined || past}
        >
          {changing ? t('Phone.settings.save') : t('Reminders.set')}
        </button>
      </div>
    </form>
  );
}

/** Whether this device shows notifications at all, by the app's setting and the system's. */
const useNotifies = (): boolean => {
  const [showNotifications] = useSetting(settingsAtom, 'showNotifications');
  return showNotifications && (!!androidNotificationBridge() || notificationPermission('granted'));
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
        <CustomTime
          initial={reminder && !due ? reminder.due_ts : nextFullHour(now)}
          changing={!!reminder}
          now={now}
          busy={busy}
          error={error}
          onSubmit={set}
          onCancel={() => setCustom(false)}
        />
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
        {t(notifies ? 'Reminders.while_open' : 'Reminders.notifications_off')}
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
