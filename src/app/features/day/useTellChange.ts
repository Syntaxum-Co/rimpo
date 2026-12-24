import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useDayToast } from './layerState';

/**
 * Says what was just done to a task while it is still being sent, so that the undo on the
 * screen is never the one of what was done before. Taking it back waits for the sending, which
 * keeps the two in order.
 */
export const useTellChange = () => {
  const { t } = useTranslation();
  const toast = useDayToast();
  return useCallback(
    (sent: Promise<void>, said: string, undo: () => Promise<void>) => {
      const failed = () => toast(t('Tasks.failed'));
      toast(said, () => {
        sent.then(undo).catch(failed);
      });
      sent.catch(failed);
    },
    [t, toast]
  );
};
