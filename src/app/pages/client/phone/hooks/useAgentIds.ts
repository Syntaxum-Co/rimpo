import { useMemo } from 'react';
import { useClientConfig } from '../../../../hooks/useClientConfig';

/** The Matrix IDs of the agents in the client config (`agents[].matrixUserId`). */
export const useAgentIds = (): string[] => {
  const { agents } = useClientConfig();
  return useMemo(
    () =>
      (Array.isArray(agents) ? agents : [])
        .map((agent) => agent?.matrixUserId)
        .filter((id): id is string => typeof id === 'string'),
    [agents]
  );
};
