import { useCallback, useEffect, useState } from 'react';
import type { AgentManagerConfig } from '../../../hooks/useClientConfig';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { GatewayRequestError, requestWorkspaceGateway } from '../agentManagerApi';
import type { NewSchedule, Schedule } from './scheduleData';

/** One agent's schedules. `off` with a Gateway that is older than they are. */
export const useSchedules = (gateway: AgentManagerConfig, agentId: string) => {
  const mx = useMatrixClient();
  const [all, setAll] = useState<Schedule[]>();
  const [state, setState] = useState<'loading' | 'ready' | 'failed' | 'off'>('loading');
  const [round, setRound] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    requestWorkspaceGateway<Schedule[]>(mx, gateway, '/schedules', { signal: abort.signal })
      .then((schedules) => {
        setAll(schedules);
        setState('ready');
      })
      .catch((error) => {
        if (abort.signal.aborted) return;
        const off = error instanceof GatewayRequestError && error.status === 404;
        setState(off ? 'off' : 'failed');
      });
    return () => abort.abort();
  }, [mx, gateway, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);

  const create = async (schedule: NewSchedule): Promise<void> => {
    const created = await requestWorkspaceGateway<Schedule>(mx, gateway, '/schedules', {
      method: 'POST',
      body: JSON.stringify(schedule),
    });
    setAll((schedules = []) => [...schedules, created]);
  };
  const resume = async (id: string): Promise<void> => {
    const resumed = await requestWorkspaceGateway<Schedule>(
      mx,
      gateway,
      `/schedules/${encodeURIComponent(id)}/resume`,
      { method: 'POST' }
    );
    setAll((schedules) => schedules?.map((item) => (item.id === id ? resumed : item)));
  };
  const remove = async (id: string): Promise<void> => {
    try {
      await requestWorkspaceGateway(mx, gateway, `/schedules/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    } catch (error) {
      // Someone else was faster, which is what was asked for.
      if (!(error instanceof GatewayRequestError && error.status === 404)) throw error;
    }
    setAll((schedules) => schedules?.filter((schedule) => schedule.id !== id));
  };

  return {
    state,
    schedules: (all ?? []).filter((schedule) => schedule.agent_id === agentId),
    reload,
    create,
    resume,
    remove,
  };
};
