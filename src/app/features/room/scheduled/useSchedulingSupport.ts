import { useCallback, useEffect, useState } from 'react';
import { useAtomValue, useStore } from 'jotai';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useAlive } from '../../../hooks/useAlive';
import type { SchedulingSupport } from './scheduledList';
import { schedulingSupportAtom } from './scheduledState';
import { checkSchedulingSupport } from './scheduler';

/**
 * Whether the server schedules messages, asked again while `active`. An earlier "no" shows as
 * checking until the new answer is here, since the server may have been set up in between.
 */
export const useSchedulingSupport = (
  active: boolean
): { support: SchedulingSupport; retry: () => void } => {
  const mx = useMatrixClient();
  const store = useStore();
  const alive = useAlive();
  const known = useAtomValue(schedulingSupportAtom);
  const [asking, setAsking] = useState(active);

  const retry = useCallback(() => {
    setAsking(true);
    checkSchedulingSupport(mx, store).finally(() => {
      if (alive()) setAsking(false);
    });
  }, [mx, store, alive]);
  useEffect(() => {
    if (active) retry();
  }, [active, retry]);

  return { support: asking && known.state !== 'on' ? { state: 'checking' } : known, retry };
};
