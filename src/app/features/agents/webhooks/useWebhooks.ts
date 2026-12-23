import { useCallback, useEffect, useState } from 'react';
import type { AgentManagerConfig } from '../../../hooks/useClientConfig';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { GatewayRequestError, requestWorkspaceGateway } from '../agentManagerApi';
import type { NewWebhook, Webhook, WebhookSecret } from './webhookData';

type Issued = Webhook & WebhookSecret;

/**
 * One agent's webhooks. `off` when the Gateway has none to offer: its operator didn't set up a
 * key for their secrets, or it is older than they are.
 */
export const useWebhooks = (gateway: AgentManagerConfig, agentId: string) => {
  const mx = useMatrixClient();
  const [all, setAll] = useState<Webhook[]>();
  const [state, setState] = useState<'loading' | 'ready' | 'failed' | 'off'>('loading');
  const [round, setRound] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    requestWorkspaceGateway<Webhook[]>(mx, gateway, '/webhooks', { signal: abort.signal })
      .then((webhooks) => {
        setAll(webhooks);
        setState('ready');
      })
      .catch((error) => {
        if (abort.signal.aborted) return;
        const off = error instanceof GatewayRequestError && error.status === 404;
        setState(off ? 'off' : 'failed');
      });
    return () => abort.abort();
  }, [mx, gateway, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);

  // The list never keeps a secret: it goes to whoever asked for it, and nowhere else.
  const keep = ({ secret, ...webhook }: Issued) => {
    setAll((webhooks = []) =>
      webhooks.some(({ id }) => id === webhook.id)
        ? webhooks.map((item) => (item.id === webhook.id ? webhook : item))
        : [...webhooks, webhook]
    );
    return { address: webhook.address, name: webhook.name, secret };
  };

  const create = async (webhook: NewWebhook): Promise<WebhookSecret> =>
    keep(
      await requestWorkspaceGateway<Issued>(mx, gateway, '/webhooks', {
        method: 'POST',
        body: JSON.stringify(webhook),
      })
    );
  const rotate = async (id: string, keepPrevious: boolean): Promise<WebhookSecret> =>
    keep(
      await requestWorkspaceGateway<Issued>(
        mx,
        gateway,
        `/webhooks/${encodeURIComponent(id)}/rotate`,
        { method: 'POST', body: JSON.stringify({ keep_previous: keepPrevious }) }
      )
    );
  const revoke = async (id: string): Promise<void> => {
    try {
      await requestWorkspaceGateway(mx, gateway, `/webhooks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    } catch (error) {
      // Someone else was faster, which is what was asked for.
      if (!(error instanceof GatewayRequestError && error.status === 404)) throw error;
    }
    setAll((webhooks) => webhooks?.filter((webhook) => webhook.id !== id));
  };

  return {
    state,
    webhooks: (all ?? []).filter((webhook) => webhook.agent_id === agentId),
    reload,
    create,
    rotate,
    revoke,
  };
};
