import { useCallback, useEffect, useState } from 'react';
import type { AgentManagerConfig } from '../../../hooks/useClientConfig';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { requestAgentManager } from '../agentManagerApi';
import type { EncryptionStatus } from './encryptionData';

const REFRESH_MS = 15_000;
/** While it starts, or right after a change here. */
const REFRESH_SOON_MS = 3_000;

const path = (agentId: string, rest = '') => `/${encodeURIComponent(agentId)}/encryption${rest}`;

/**
 * The state of a saved agent's own device, asked again while the screen is in view, and what an
 * administrator may do about it. The Gateway decides whether each action is allowed.
 */
export const useAgentEncryption = (gateway: AgentManagerConfig, agentId: string) => {
  const mx = useMatrixClient();
  const [status, setStatus] = useState<EncryptionStatus>();
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0);
  const settling = status?.state === 'starting';

  useEffect(() => {
    const abort = new AbortController();
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      requestAgentManager<EncryptionStatus>(mx, gateway, path(agentId), { signal: abort.signal })
        .then((answer) => {
          if (abort.signal.aborted) return;
          setStatus(answer);
          setFailed(false);
        })
        .catch(() => {
          // An old answer would look current.
          if (abort.signal.aborted) return;
          setStatus(undefined);
          setFailed(true);
        });
    };
    refresh();
    const timer = window.setInterval(refresh, settling ? REFRESH_SOON_MS : REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      abort.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [mx, gateway, agentId, settling, asked]);

  const reload = useCallback(() => setAsked((n) => n + 1), []);

  const post = useCallback(
    (rest: string, body?: Record<string, string>) =>
      requestAgentManager<void>(mx, gateway, path(agentId, rest), {
        method: 'POST',
        body: body && JSON.stringify(body),
      }).finally(reload),
    [mx, gateway, agentId, reload]
  );

  return {
    status,
    failed,
    reload,
    reset: useCallback(() => post('/reset'), [post]),
    /** The password goes to the Gateway for this one call; nothing here keeps it. */
    replaceIdentity: useCallback(
      (password: string) => post('/cross-signing', { password }),
      [post]
    ),
    acceptIdentity: useCallback(
      (userId: string, key: string) =>
        post(`/identities/${encodeURIComponent(userId)}/accept`, { key }),
      [post]
    ),
  };
};
