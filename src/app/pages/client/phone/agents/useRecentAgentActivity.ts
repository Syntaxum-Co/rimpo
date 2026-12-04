import { useMemo } from 'react';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { AgentActivity, PhoneAgent, recentAgentReports } from '../data/agents';
import { useRoomListRevision } from '../hooks/usePreview';

/**
 * The latest completed agent reports (`com.rimpo.agent.report`, checked by `readAgentReport`)
 * that the listed agents posted in the rooms they are listed for, newest first. Read from the
 * live timelines the client already has; recomputed when the room list's timelines change.
 */
export const useRecentAgentActivity = (agents: PhoneAgent[], limit = 10): AgentActivity[] => {
  const mx = useMatrixClient();
  const revision = useRoomListRevision();
  return useMemo(() => {
    const roomIds = new Set(agents.flatMap((agent) => agent.roomIdsHere));
    const rooms = Array.from(roomIds, (roomId) => ({
      roomId,
      events: mx.getRoom(roomId)?.getLiveTimeline().getEvents() ?? [],
    }));
    return recentAgentReports(rooms, agents, limit);
    // `revision` changes when a live timeline gains events, which `mx` does not show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mx, agents, limit, revision]);
};
