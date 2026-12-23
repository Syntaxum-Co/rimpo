import React, { ReactNode, useEffect, useMemo, useState } from 'react';
import { AutoDiscoveryInfoProvider } from '../../hooks/useAutoDiscoveryInfo';
import { autoDiscovery, AutoDiscoveryInfo } from '../../cs-api';
import { getMxIdServer } from '../../utils/matrix';
import { ClientConfigProvider, useClientConfig } from '../../hooks/useClientConfig';
import { currentGatewayRuntime, nativeAgentManager } from '../../features/agents/gatewayEndpoint';

type AutoDiscoveryProps = {
  userId: string;
  baseUrl: string;
  children: ReactNode;
};
export function AutoDiscovery({ userId, baseUrl, children }: AutoDiscoveryProps) {
  const config = useClientConfig();
  const [info, setInfo] = useState<AutoDiscoveryInfo>();

  useEffect(() => {
    let current = true;
    let announced = false;
    const discover = async () => {
      if (announced) return;
      const [, found] = await autoDiscovery(fetch, getMxIdServer(userId) ?? userId);
      if (!current || announced || !found) return;
      // Without a network the answer names a homeserver and nothing else.
      announced = Object.keys(found).length > 1;
      setInfo(found);
    };
    discover();
    // An app opened offline looks again once there is a network. What was found stays, so a
    // network that comes and goes doesn't close what depends on it.
    window.addEventListener('online', discover);
    return () => {
      current = false;
      window.removeEventListener('online', discover);
    };
  }, [userId]);

  const clientConfig = useMemo(() => {
    const agentManager = nativeAgentManager(
      config.agentManager,
      info,
      baseUrl,
      currentGatewayRuntime()
    );
    return agentManager === config.agentManager ? config : { ...config, agentManager };
  }, [config, info, baseUrl]);

  const fallback: AutoDiscoveryInfo = useMemo(
    () => ({
      'm.homeserver': {
        base_url: baseUrl,
      },
    }),
    [baseUrl]
  );

  return (
    <AutoDiscoveryInfoProvider value={info ?? fallback}>
      <ClientConfigProvider value={clientConfig}>{children}</ClientConfigProvider>
    </AutoDiscoveryInfoProvider>
  );
}
