import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAtomValue } from 'jotai';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useClientConfig } from '../../../../hooks/useClientConfig';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import {
  AGENT_DIRECTORY_CHANGED,
  agentManagerAvailable,
  fetchAgentDirectory,
} from '../../../../features/agents/agentManagerApi';
import { AGENT_DECLARATION_EVENT, declaredAgents } from '../../../../features/agents/agentActions';
import { useForceUpdate } from '../../../../hooks/useForceUpdate';
import { useStateEventCallback } from '../../../../hooks/useStateEventCallback';
import {
  agentMatrixIds,
  agentsForRooms,
  declaredDirectory,
  withDeclared,
  DirectoryResult,
  PhoneAgent,
  ResolvedDirectory,
  resolveDirectory,
} from '../data/agents';
import { usePhoneEntry } from '../state';
import { useSpaceEntries } from '../hooks/useSpaceGraph';

/**
 * The last Gateway answer, shared by the tab and the detail screens so moving between them
 * does not ask again. `retried` records that the one retry on focus after a failure was used.
 */
type Cached = { key: string; result: DirectoryResult; at: number; retried: boolean };
let cached: Cached | undefined;
const FRESH_MS = 30_000;

// A change made in the Agent Manager (whose screens replace the tab) makes the cache stale
// even when no directory hook is mounted to hear it.
if (typeof window !== 'undefined') {
  window.addEventListener(AGENT_DIRECTORY_CHANGED, () => {
    cached = undefined;
  });
}

export type AgentDirectory = ResolvedDirectory & {
  /** The Gateway was asked and has not answered yet. */
  loading: boolean;
  /** The same directory across every joined room, for an agent outside the current space. */
  everywhere: PhoneAgent[];
  /** Every agent's Matrix ID, in any room or none: the config's, plus the Gateway's. */
  matrixUserIds: string[];
};

/**
 * The agents the user can call in the current space: the Gateway's user directory when one is
 * configured, else the static `agents` config. If the Gateway fails, the static config stands
 * in and `unavailable` is set; it is asked again once, on the next window focus, and never in
 * a loop. A change from the Agent Manager asks again.
 */
export const useAgentDirectory = (): AgentDirectory => {
  const mx = useMatrixClient();
  const { agents: staticAgents, agentManager } = useClientConfig();
  const [entry] = usePhoneEntry();
  const { roomsFor } = useSpaceEntries();
  const joined = useAtomValue(allRoomsAtom);
  const gateway =
    agentManager && agentManagerAvailable(mx, agentManager) ? agentManager : undefined;
  const key = gateway ? `${mx.getSafeUserId()} ${mx.getHomeserverUrl()}` : undefined;
  const [answer, setAnswer] = useState<{ key: string; result: DirectoryResult } | undefined>(() =>
    key && cached?.key === key ? cached : undefined
  );
  const result = key && answer?.key === key ? answer.result : undefined;

  useEffect(() => {
    if (!gateway || !key) return undefined;
    let request: AbortController | undefined;

    const load = (retried: boolean) => {
      request?.abort();
      const current = new AbortController();
      request = current;
      fetchAgentDirectory(mx, gateway, { signal: current.signal })
        .then(
          (agents): DirectoryResult =>
            Array.isArray(agents) ? { ok: true, agents } : { ok: false }
        )
        .catch((): DirectoryResult => ({ ok: false }))
        .then((next) => {
          if (current.signal.aborted) return;
          cached = { key, result: next, at: Date.now(), retried };
          setAnswer({ key, result: next });
        });
    };

    const retryOnce = () => {
      if (cached?.key !== key || cached.result.ok || cached.retried) return;
      cached.retried = true;
      load(true);
    };
    const reload = () => load(false);

    const fresh = cached?.key === key && Date.now() - cached.at < FRESH_MS;
    if (fresh && cached) setAnswer({ key, result: cached.result });
    else load(false);
    window.addEventListener('focus', retryOnce);
    window.addEventListener(AGENT_DIRECTORY_CHANGED, reload);
    return () => {
      request?.abort();
      window.removeEventListener('focus', retryOnce);
      window.removeEventListener(AGENT_DIRECTORY_CHANGED, reload);
    };
  }, [mx, gateway, key]);

  const loading = !!gateway && result === undefined;
  const entryRooms = useMemo(() => new Set(roomsFor(entry)), [roomsFor, entry]);
  const joinedRooms = useMemo(() => new Set(joined), [joined]);

  // Bots that declare themselves in a joined room (`com.rimpo.agent`), such as an E2EE bot.
  const [declarationRevision, onDeclaration] = useForceUpdate();
  useStateEventCallback(
    mx,
    useCallback(
      (event) => {
        if (event.getType() === AGENT_DECLARATION_EVENT) onDeclaration();
      },
      [onDeclaration]
    )
  );
  const declared = useMemo(
    () =>
      declaredDirectory(
        joined.flatMap((roomId) => {
          const room = mx.getRoom(roomId);
          return room ? declaredAgents(room) : [];
        })
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mx, joined, declarationRevision]
  );

  const answered = gateway ? result : undefined;
  const matrixUserIds = useMemo(
    () => agentMatrixIds(staticAgents, answered),
    [staticAgents, answered]
  );

  return useMemo(() => {
    const declaredHere = agentsForRooms(declared, entryRooms);
    const declaredEverywhere = agentsForRooms(declared, joinedRooms);
    if (loading) {
      return {
        agents: declaredHere,
        everywhere: declaredEverywhere,
        source: 'gateway',
        unavailable: false,
        loading,
        matrixUserIds,
      };
    }
    const here = resolveDirectory(answered, staticAgents, entryRooms);
    return {
      ...here,
      agents: withDeclared(here.agents, declaredHere),
      everywhere: withDeclared(
        resolveDirectory(answered, staticAgents, joinedRooms).agents,
        declaredEverywhere
      ),
      loading,
      matrixUserIds,
    };
  }, [loading, answered, staticAgents, entryRooms, joinedRooms, matrixUserIds, declared]);
};
