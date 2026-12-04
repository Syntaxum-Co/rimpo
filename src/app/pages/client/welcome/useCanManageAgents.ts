import { useEffect, useState } from 'react';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useClientConfig } from '../../../hooks/useClientConfig';
import {
  agentManagerAvailable,
  requestAgentManager,
} from '../../../features/agents/agentManagerApi';

let cachedAnswer: boolean | undefined;

/**
 * Whether the Agent Manager can be opened. The Gateway decides (it answers 403
 * to people who are not workspace administrators); this only asks it once.
 */
export const useCanManageAgents = (): boolean => {
  const mx = useMatrixClient();
  const { agentManager } = useClientConfig();
  const available = !!agentManager && agentManagerAvailable(mx, agentManager);
  const [canManage, setCanManage] = useState(available && cachedAnswer === true);

  useEffect(() => {
    if (!available || !agentManager) return undefined;
    if (cachedAnswer !== undefined) {
      setCanManage(cachedAnswer);
      return undefined;
    }
    const controller = new AbortController();
    requestAgentManager<unknown>(mx, agentManager, '', { signal: controller.signal })
      .then(() => {
        cachedAnswer = true;
        setCanManage(true);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        cachedAnswer = false;
        setCanManage(false);
      });
    return () => controller.abort();
  }, [mx, agentManager, available]);

  return available && canManage;
};
