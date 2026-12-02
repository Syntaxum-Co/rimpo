import type { AgentManagerConfig } from '../../hooks/useClientConfig';

export type GatewayRuntime = { tauri: boolean; protocol: string; hostname: string };

const WEB_GATEWAY_BASE = '/rimpo-gateway/v1/workspace';
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

const trimSlashes = (value: string) => value.replace(/\/+$/, '');

export const currentGatewayRuntime = (): GatewayRuntime => ({
  tauri: '__TAURI_INTERNALS__' in window,
  protocol: window.location.protocol,
  hostname: window.location.hostname,
});

export const workspaceGatewayBase = (
  config: AgentManagerConfig | undefined,
  homeserverUrl: string,
  runtime: GatewayRuntime
): string | undefined => {
  if (!config || trimSlashes(config.homeserverUrl) !== trimSlashes(homeserverUrl)) return undefined;

  if (runtime.tauri) {
    if (!config.gatewayUrl) return undefined;
    let gateway: URL;
    try {
      gateway = new URL(config.gatewayUrl);
    } catch {
      return undefined;
    }
    if (gateway.protocol !== 'https:') return undefined;
    return `${trimSlashes(gateway.href)}/v1/workspace`;
  }

  const secureOrigin =
    runtime.protocol === 'https:' ||
    (runtime.protocol === 'http:' && LOOPBACK_HOSTS.includes(runtime.hostname));
  return secureOrigin ? WEB_GATEWAY_BASE : undefined;
};
