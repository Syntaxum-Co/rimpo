import { useCallback, useEffect, useState } from 'react';
import type { MatrixClient } from 'matrix-js-sdk';
import type { AgentManagerConfig } from '../../hooks/useClientConfig';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { AGENT_DIRECTORY_CHANGED, ManagedAgent, requestAgentManager } from './agentManagerApi';

const byId = (a: ManagedAgent, b: ManagedAgent) => a.id.localeCompare(b.id);

// The last list, so a screen pushed from another (the phone's list and editor) starts with it
// while it asks again. It belongs to one session: signing out, or in as someone else, starts a
// new Matrix client, and the list kept for the old one is dropped.
let lastList:
  | { client: MatrixClient; gateway: AgentManagerConfig; agents: ManagedAgent[] }
  | undefined;

export type ManagedAgents = {
  /** Undefined until the first answer. */
  agents?: ManagedAgent[];
  /** The last load failure, if any. */
  error?: unknown;
  reload: () => void;
  /** Saves (creates or replaces) an agent; the directories are told to refresh. */
  save: (agent: ManagedAgent) => Promise<ManagedAgent>;
  /**
   * Deletes an agent; the directories are told to refresh. With `defer`, the agent stays in
   * the list until `defer` calls the function it gets (e.g. once the screen has left).
   */
  remove: (agentId: string, defer?: (drop: () => void) => void) => Promise<void>;
};

/**
 * The workspace Agent Manager's data: the agent list from the Gateway's admin API, and the
 * save and delete calls. Desktop's `AgentManager` and the phone's screens share it.
 */
export const useManagedAgents = (gateway: AgentManagerConfig): ManagedAgents => {
  const mx = useMatrixClient();
  if (lastList && lastList.client !== mx) lastList = undefined;
  const [agents, setAgents] = useState<ManagedAgent[] | undefined>(() =>
    lastList?.gateway === gateway ? lastList.agents : undefined
  );
  const [error, setError] = useState<unknown>();
  const [reloads, setReloads] = useState(0);

  const update = useCallback(
    (change: (previous: ManagedAgent[]) => ManagedAgent[]) =>
      setAgents((previous) => {
        const next = change(previous ?? []).sort(byId);
        lastList = { client: mx, gateway, agents: next };
        return next;
      }),
    [gateway, mx]
  );

  useEffect(() => {
    const abort = new AbortController();
    setError(undefined);
    requestAgentManager<ManagedAgent[]>(mx, gateway, '', { signal: abort.signal })
      .then((list) => {
        lastList = { client: mx, gateway, agents: list };
        setAgents(list);
      })
      .catch((failure) => {
        if (!abort.signal.aborted) setError(failure);
      });
    return () => abort.abort();
  }, [gateway, mx, reloads]);

  const reload = useCallback(() => setReloads((n) => n + 1), []);

  const save = useCallback(
    async (agent: ManagedAgent) => {
      const result = await requestAgentManager<ManagedAgent>(
        mx,
        gateway,
        `/${encodeURIComponent(agent.id)}`,
        { method: 'PUT', body: JSON.stringify(agent) }
      );
      update((previous) => [...previous.filter(({ id }) => id !== result.id), result]);
      window.dispatchEvent(new Event(AGENT_DIRECTORY_CHANGED));
      return result;
    },
    [mx, gateway, update]
  );

  const remove = useCallback(
    async (agentId: string, defer?: (drop: () => void) => void) => {
      await requestAgentManager<void>(mx, gateway, `/${encodeURIComponent(agentId)}`, {
        method: 'DELETE',
      });
      const drop = () => {
        update((previous) => previous.filter(({ id }) => id !== agentId));
        window.dispatchEvent(new Event(AGENT_DIRECTORY_CHANGED));
      };
      if (defer) defer(drop);
      else drop();
    },
    [mx, gateway, update]
  );

  return { agents, error, reload, save, remove };
};
