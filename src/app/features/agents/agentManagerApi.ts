import type { MatrixClient } from 'matrix-js-sdk';
import type { AgentManagerConfig } from '../../hooks/useClientConfig';
import type { ProviderId } from './providers';
import { currentGatewayRuntime, workspaceGatewayBase } from './gatewayEndpoint';

export type ManagedAgent = {
  id: string;
  matrix_user_id: string;
  name: string;
  description: string;
  system_prompt: string;
  model: string;
  provider: ProviderId;
  temperature: number;
  max_tokens: number;
  daily_request_limit: number;
  enabled: boolean;
  rooms: Record<string, { share_with_provider: ProviderId; allowed_senders: string[] }>;
};

export type AgentExecution = {
  execution_id: string;
  status: string;
  created_at: string;
  usage?: { cost_usd?: number | null };
};

const gatewayBase = (mx: MatrixClient, config?: AgentManagerConfig) =>
  workspaceGatewayBase(config, mx.getHomeserverUrl(), currentGatewayRuntime());

export const agentManagerAvailable = (mx: MatrixClient, config?: AgentManagerConfig): boolean =>
  gatewayBase(mx, config) !== undefined;

/** A failed Gateway request; `status` is the HTTP status, or 0 when nothing answered. */
export class GatewayRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'GatewayRequestError';
  }
}

export async function requestWorkspaceGateway<T>(
  mx: MatrixClient,
  config: AgentManagerConfig,
  path: string,
  options?: RequestInit
): Promise<T> {
  const token = mx.getAccessToken();
  const base = gatewayBase(mx, config);
  if (!base || !token) {
    throw new GatewayRequestError('Sign in with the configured workspace homeserver.', 0);
  }

  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    mode: base.startsWith('/') ? 'same-origin' : 'cors',
  });
  if (response.status === 401 || response.status === 403) {
    throw new GatewayRequestError('Workspace administrator access is required.', response.status);
  }
  if (response.status === 409) {
    throw new GatewayRequestError(
      'That agent ID or Matrix account is already in use.',
      response.status
    );
  }
  if (response.status === 422) {
    throw new GatewayRequestError(
      'Check the agent configuration and its provisioned Matrix account.',
      response.status
    );
  }
  // A deletion answers 204 with no body.
  if (response.status === 204) return undefined as T;
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw new GatewayRequestError('The workspace Agent Gateway is unavailable.', response.status);
  }
  return response.json();
}

export function requestAgentManager<T>(
  mx: MatrixClient,
  config: AgentManagerConfig,
  path: string,
  options?: RequestInit
): Promise<T> {
  return requestWorkspaceGateway(mx, config, `/agents${path}`, options);
}

export type AgentDirectoryEntry = {
  id: string;
  name: string;
  matrixUserId: string;
  description: string;
  provider: ProviderId;
  model: string;
  roomIds: string[];
};

export const fetchAgentDirectory = (
  mx: MatrixClient,
  config: AgentManagerConfig,
  options?: RequestInit
): Promise<AgentDirectoryEntry[]> =>
  requestWorkspaceGateway(mx, config, '/directory/agents', options);

export const AGENT_DIRECTORY_CHANGED = 'rimpo:agent-directory-changed';

export const agentManagerError = (error: unknown): string =>
  error instanceof Error ? error.message : 'The request could not be completed.';
