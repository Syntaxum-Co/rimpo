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

/** Where a homeserver's `/.well-known/matrix/client` says its Agent Gateway is. */
export const GATEWAY_DISCOVERY_KEY = 'com.rimpo.gateway';

/**
 * The Gateway for a native app, which one build serves any homeserver with. What the build was
 * configured with comes first. Otherwise the homeserver's own announcement counts, but only when
 * it is about the server this session is on: the Gateway receives the session's access token.
 */
export const nativeAgentManager = (
  configured: AgentManagerConfig | undefined,
  discovery: Record<string, unknown> | undefined,
  homeserverUrl: string,
  runtime: GatewayRuntime
): AgentManagerConfig | undefined => {
  if (!runtime.tauri || workspaceGatewayBase(configured, homeserverUrl, runtime)) return configured;
  const field = (key: string): unknown =>
    (discovery?.[key] as { base_url?: unknown } | null | undefined)?.base_url;
  const announced = field(GATEWAY_DISCOVERY_KEY);
  const homeserver = field('m.homeserver');
  if (typeof announced !== 'string' || typeof homeserver !== 'string') return configured;
  if (trimSlashes(homeserver) !== trimSlashes(homeserverUrl)) return configured;
  const found = { homeserverUrl, gatewayUrl: announced };
  return workspaceGatewayBase(found, homeserverUrl, runtime) ? found : configured;
};
