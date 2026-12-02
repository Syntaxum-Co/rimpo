import type { MatrixClient } from 'matrix-js-sdk';
import type { ProviderId } from './providers';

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

export const agentManagerAvailable = (mx: MatrixClient, homeserverUrl?: string) => {
  const secureOrigin =
    window.location.protocol === 'https:' ||
    (window.location.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname));
  return (
    secureOrigin &&
    !('__TAURI_INTERNALS__' in window) &&
    typeof homeserverUrl === 'string' &&
    homeserverUrl.replace(/\/+$/, '') === mx.getHomeserverUrl().replace(/\/+$/, '')
  );
};

export async function requestWorkspaceGateway<T>(
  mx: MatrixClient,
  homeserverUrl: string,
  path: string,
  options?: RequestInit
): Promise<T> {
  const token = mx.getAccessToken();
  if (!agentManagerAvailable(mx, homeserverUrl) || !token) {
    throw new Error('Sign in with the configured workspace homeserver.');
  }

  const response = await fetch(`/rimpo-gateway/v1/workspace${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    mode: 'same-origin',
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error('Workspace administrator access is required.');
  }
  if (response.status === 409) {
    throw new Error('That agent ID or Matrix account is already in use.');
  }
  if (response.status === 422) {
    throw new Error('Check the agent configuration and its provisioned Matrix account.');
  }
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('The workspace Agent Gateway is unavailable.');
  }
  return response.json();
}

export function requestAgentManager<T>(
  mx: MatrixClient,
  homeserverUrl: string,
  path: string,
  options?: RequestInit
): Promise<T> {
  return requestWorkspaceGateway(mx, homeserverUrl, `/agents${path}`, options);
}

export const AGENT_DIRECTORY_CHANGED = 'rimpo:agent-directory-changed';

export const agentManagerError = (error: unknown): string =>
  error instanceof Error ? error.message : 'The request could not be completed.';
