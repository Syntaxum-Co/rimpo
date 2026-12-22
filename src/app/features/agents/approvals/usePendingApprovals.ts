import { useCallback, useEffect, useRef } from 'react';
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

/** What this person answered in this session, until the Gateway's own word arrives. */
const answeredAtom = atom<Record<string, 'approved' | 'denied' | undefined>>({});

export const useAnsweredApproval = (id: string) => useAtomValue(answeredAtom)[id];

/** The tool calls waiting for this administrator; undefined for everyone else. */
export const usePendingApprovals = (): ToolApproval[] | undefined => {
  const mx = useMatrixClient();
  const pending = useAtomValue(pendingAtom);
  return pending?.client === mx ? pending.approvals : undefined;
};

/** Raised to read the waiting requests again before the next interval. */
const refreshAtom = atom(0);

/** Reads the list again when a request this administrator could answer is not in it yet. */
export const useApprovalLookup = (id: string, waiting: boolean): ToolApproval | undefined => {
  const pending = usePendingApprovals();
  const refresh = useSetAtom(refreshAtom);
  const found = pending?.find((approval) => approval.id === id);
  const missing = waiting && !!pending && !found;
  useEffect(() => {
    if (missing) refresh((count) => count + 1);
    // Once per request: an answered one is not coming back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, missing]);
  return waiting ? found : undefined;
};

/** Drops a request from the list, once decided. */
export const useSettleApproval = () => {
  const setPending = useSetAtom(pendingAtom);
  const setAnswered = useSetAtom(answeredAtom);
  return useCallback(
    (id: string, answer: 'approved' | 'denied') => {
      setAnswered((answered) => ({ ...answered, [id]: answer }));
      setPending(
        (pending) =>
          pending && { ...pending, approvals: pending.approvals.filter((item) => item.id !== id) }
      );
    },
    [setPending, setAnswered]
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
  const asked = useAtomValue(refreshAtom);
  const refreshNow = useRef<() => void>();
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
    refreshNow.current = refresh;
    refresh();
    const timer = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      abort.abort();
      refreshNow.current = undefined;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      setPending(undefined);
    };
  }, [mx, agentManager, available, setPending]);

  useEffect(() => {
    if (asked) refreshNow.current?.();
  }, [asked]);

  return null;
}
