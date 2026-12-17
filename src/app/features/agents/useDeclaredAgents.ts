import { useCallback, useMemo } from 'react';
import type { Room } from 'matrix-js-sdk';
import { useForceUpdate } from '../../hooks/useForceUpdate';
import { useStateEventCallback } from '../../hooks/useStateEventCallback';
import { AGENT_DECLARATION_EVENT, AgentDeclaration, declaredAgents } from './agentActions';

/** The agents declared in the room (`com.rimpo.agent`), kept current as its state changes. */
export const useDeclaredAgents = (room: Room): AgentDeclaration[] => {
  const [updateCount, forceUpdate] = useForceUpdate();
  useStateEventCallback(
    room.client,
    useCallback(
      (event) => {
        if (event.getRoomId() !== room.roomId) return;
        const type = event.getType();
        // A declaration counts only while its account is joined.
        if (type === AGENT_DECLARATION_EVENT || type === 'm.room.member') forceUpdate();
      },
      [room, forceUpdate]
    )
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => declaredAgents(room), [room, updateCount]);
};
