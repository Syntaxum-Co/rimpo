import { useCallback, useEffect } from 'react';
import { atom, useAtomValue, useSetAtom } from 'jotai';
import type { MatrixClient } from 'matrix-js-sdk';
import { useClientConfig } from '../../../hooks/useClientConfig';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import {
  agentManagerAvailable,
  GatewayRequestError,
  requestWorkspaceGateway,
} from '../agentManagerApi';
import type { ToolApproval } from './approvalData';

const REFRESH_INTERVAL_MS = 30_000;

/** The waiting requests of one session; undefined until the Gateway has let it see them. */
const pendingAtom = atom<{ client: MatrixClient; approvals: ToolApproval[] } | undefined>(
  undefined
);

/** The tool calls waiting for this administrator; undefined for everyone else. */
export const usePendingApprovals = (): ToolApproval[] | undefined => {
  const mx = useMatrixClient();
  const pending = useAtomValue(pendingAtom);
  return pending?.client === mx ? pending.approvals : undefined;
};

/** Drops a request from the list, once decided. */
export const useSettleApproval = () => {
  const setPending = useSetAtom(pendingAtom);
  return useCallback(
    (id: string) =>
      setPending(
        (pending) =>
          pending && { ...pending, approvals: pending.approvals.filter((item) => item.id !== id) }
      ),
    [setPending]
  );
};

/**
 * Keeps the waiting requests up to date while the app is in view: they lapse in minutes, so an
 * administrator should see them from any screen. The Gateway decides who administers. It is
 * asked once per session, and not again after it refuses.
 */
export function ApprovalWatcher() {
  const mx = useMatrixClient();
  const { agentManager } = useClientConfig();
  const setPending = useSetAtom(pendingAtom);
  const available = !!agentManager && agentManagerAvailable(mx, agentManager);

  useEffect(() => {
    if (!available || !agentManager) return undefined;
    const abort = new AbortController();
    let refused = false;
    let asking = false;
    const refresh = () => {
      if (refused || asking || document.visibilityState === 'hidden') return;
      asking = true;
      requestWorkspaceGateway<ToolApproval[]>(mx, agentManager, '/approvals', {
        signal: abort.signal,
      })
        .then((approvals) => {
          if (!abort.signal.aborted) setPending({ client: mx, approvals });
        })
        .catch((error) => {
          if (abort.signal.aborted || !(error instanceof GatewayRequestError)) return;
          if ([401, 403, 404].includes(error.status)) {
            refused = true;
            setPending(undefined);
          }
        })
        .finally(() => {
          asking = false;
        });
    };
    refresh();
    const timer = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      abort.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      setPending(undefined);
    };
  }, [mx, agentManager, available, setPending]);

  return null;
}
