import React, { ReactNode, createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Room } from 'matrix-js-sdk';
import { Membership, StateEvent } from '../../../types/matrix/room';
import { useClientConfig } from '../../hooks/useClientConfig';
import { useIsNotes } from '../notes/useNotes';
import { useStateEvent } from '../../hooks/useStateEvent';
import { getRoomAgents, RoomAgent } from './agentEvents';
import { mergeRoomAgents } from './agentActions';
import { useDeclaredAgents } from './useDeclaredAgents';
import {
  AGENT_DIRECTORY_CHANGED,
  agentManagerAvailable,
  requestWorkspaceGateway,
} from './agentManagerApi';

const EMPTY_AGENTS: RoomAgent[] = [];
const REFRESH_INTERVAL_MS = 30_000;
const DirectoryContext = createContext(EMPTY_AGENTS);

export const useRoomAgentDirectory = () => useContext(DirectoryContext);

export function RoomAgentDirectory({ room, children }: { room: Room; children: ReactNode }) {
  const { agents, agentManager } = useClientConfig();
  const managed = !!agentManager;
  const encrypted = useStateEvent(room, StateEvent.RoomEncryption);
  const member = useStateEvent(room, StateEvent.RoomMember, room.client.getUserId() ?? '');
  const membership = member?.getContent().membership ?? room.getMyMembership();
  const joined = membership === Membership.Join;
  const declared = useDeclaredAgents(room);
  // There are no agents to ask for in one's own notes.
  const notes = useIsNotes(room.roomId);
  const canQuery =
    !notes && joined && !!agentManager && agentManagerAvailable(room.client, agentManager);
  const [directory, setDirectory] = useState<RoomAgent[]>(EMPTY_AGENTS);
  const staticAgents = useMemo(() => getRoomAgents(agents, room.roomId), [agents, room.roomId]);

  useEffect(() => {
    if (!agentManager || !canQuery) return undefined;
    let current: AbortController | undefined;
    const refresh = () => {
      current?.abort();
      const request = new AbortController();
      current = request;
      requestWorkspaceGateway<Omit<RoomAgent, 'roomIds'>[]>(
        room.client,
        agentManager,
        `/rooms/${encodeURIComponent(room.roomId)}/agents`,
        { signal: request.signal }
      )
        .then((results) => {
          if (!request.signal.aborted) {
            const withRoom = results.map((summary) => ({ ...summary, roomIds: [room.roomId] }));
            setDirectory(getRoomAgents(withRoom, room.roomId));
          }
        })
        .catch(() => {
          if (!request.signal.aborted) setDirectory(EMPTY_AGENTS);
        });
    };

    refresh();
    const timer = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    const invalidate = () => {
      setDirectory(EMPTY_AGENTS);
      refresh();
    };
    window.addEventListener('focus', refresh);
    window.addEventListener(AGENT_DIRECTORY_CHANGED, invalidate);
    return () => {
      current?.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(AGENT_DIRECTORY_CHANGED, invalidate);
    };
  }, [agentManager, canQuery, room]);

  const roomAgents = managed ? directory : staticAgents;
  const listed = joined && (!managed || canQuery) ? roomAgents : EMPTY_AGENTS;
  // Bots that declare themselves in the room count too. In an encrypted room, only agents that
  // handle encryption themselves are left, wherever they come from.
  const value = useMemo(
    () => (joined ? mergeRoomAgents(listed, declared, !!encrypted) : EMPTY_AGENTS),
    [joined, listed, declared, encrypted]
  );
  return <DirectoryContext.Provider value={value}>{children}</DirectoryContext.Provider>;
}
