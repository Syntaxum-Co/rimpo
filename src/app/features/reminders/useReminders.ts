import { useCallback, useState } from 'react';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useAlive } from '../../hooks/useAlive';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { timeHourMinute } from '../../utils/time';
import { remindersAtom } from './reminderAtoms';
import {
  findReminder,
  MAX_REMINDERS,
  Reminder,
  ReminderChange,
  RemindersError,
} from './reminderList';
import { reminderDay } from './reminderTimes';
import { writeReminder } from './writeReminder';

export const useReminder = (roomId: string, eventId: string): Reminder | undefined =>
  findReminder(useAtomValue(remindersAtom), { room_id: roomId, event_id: eventId });

/** Sets or removes a reminder, with what to show meanwhile. `change` tells whether it worked. */
export const useChangeReminder = () => {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const change = useCallback(
    async (next: ReminderChange): Promise<boolean> => {
      setBusy(true);
      setError(undefined);
      try {
        await writeReminder(mx, next);
        return true;
      } catch (failure) {
        const reason = failure instanceof RemindersError && failure.reason;
        if (alive()) {
          if (reason === 'full') {
            setError(t('Reminders.full', { count: MAX_REMINDERS }));
          } else if (reason === 'outdated') {
            setError(t('Reminders.outdated'));
          } else setError(t('Reminders.failed'));
        }
        return false;
      } finally {
        if (alive()) setBusy(false);
      }
    },
    [mx, alive, t]
  );

  return { change, busy, error };
};

/** Writes a reminder's time in words: "tomorrow, 9:00 AM". */
export const useReminderWhen = (): ((ts: number, now: number) => string) => {
  const { t, i18n } = useTranslation();
  const [hour24Clock] = useSetting(settingsAtom, 'hour24Clock');
  return useCallback(
    (ts, now) =>
      t('Reminders.when', {
        day: reminderDay(ts, now, i18n.language),
        time: timeHourMinute(ts, hour24Clock),
      }),
    [t, i18n.language, hour24Clock]
  );
};
