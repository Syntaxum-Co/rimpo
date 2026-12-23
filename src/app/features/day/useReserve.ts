import { useCallback } from 'react';
import { useStore } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { settingsAtom } from '../../state/settings';
import { formatTime } from '../calendar/eventWords';
import type { TaskRef } from '../tasks/taskIndex';
import { AccountListError, parseList, TASK_SLOTS } from './accountList';
import { useDayToast } from './layerState';
import type { Gap } from './dayPlan';
import { slotIn } from './slotIn';
import { useSlots } from './useDayChanges';

/** Keeps an hour of some free time for a task, and says so. */
export const useReserve = () => {
  const mx = useMatrixClient();
  const store = useStore();
  const { t, i18n } = useTranslation();
  const toast = useDayToast();
  const { reserve, release } = useSlots();
  return useCallback(
    async (task: TaskRef, gap: Gap) => {
      const { from, to } = slotIn(gap);
      const stored = mx.getAccountData(TASK_SLOTS.type as any)?.getContent();
      const before = parseList(TASK_SLOTS, stored).find(
        ({ event_id: eventId }) => eventId === task.event_id
      );
      const failed = () => toast(t('Day.failed'));
      try {
        await reserve(task, from, to);
        const { hour24Clock } = store.get(settingsAtom);
        toast(
          t('Day.slot.reserved', { time: formatTime(from, i18n.language, hour24Clock) }),
          () => {
            const undo = before ? reserve(before, before.start_ts, before.end_ts) : release(task);
            undo.catch(failed);
          }
        );
      } catch (error) {
        const full = error instanceof AccountListError && error.reason === 'full';
        toast(t(full ? 'Day.slot.full' : 'Day.failed'));
      }
    },
    [mx, store, t, i18n.language, toast, reserve, release]
  );
};
