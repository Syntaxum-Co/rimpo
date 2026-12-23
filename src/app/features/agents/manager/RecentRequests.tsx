import React, { useEffect, useState } from 'react';
import { Text } from 'folds';
import { useTranslation } from 'react-i18next';
import type { AgentManagerConfig } from '../../../hooks/useClientConfig';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { AgentExecution, requestAgentManager } from '../agentManagerApi';
import * as css from './agentForm.css';

const STATUS_KEYS: Record<string, string> = {
  queued: 'Pages.agentManager.status.queued',
  processing: 'Pages.agentManager.status.processing',
  completed: 'Pages.agentManager.status.completed',
  failed: 'Pages.agentManager.status.failed',
  expired: 'Pages.agentManager.status.expired',
  denied: 'Pages.agentManager.status.denied',
  delivery_denied: 'Pages.agentManager.status.delivery_denied',
  provider_unavailable: 'Pages.agentManager.status.provider_unavailable',
  rate_limited: 'Pages.agentManager.status.rate_limited',
  untrusted_sender: 'Pages.agentManager.status.untrusted_sender',
  undecryptable: 'Pages.agentManager.status.undecryptable',
  encryption_unavailable: 'Pages.agentManager.status.encryption_unavailable',
  encryption_failed: 'Pages.agentManager.status.encryption_failed',
  file_refused: 'Agents.files.refused',
  asking: 'Schedules.collecting',
  collecting: 'Schedules.collecting',
};

/** What came of the latest requests to an agent, and what they cost. */
export function RecentRequests({
  agentId,
  gateway,
}: {
  agentId: string;
  gateway: AgentManagerConfig;
}) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const [requests, setRequests] = useState<AgentExecution[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    requestAgentManager<AgentExecution[]>(
      mx,
      gateway,
      `/${encodeURIComponent(agentId)}/executions`,
      { signal: abort.signal }
    )
      .then(setRequests)
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [agentId, gateway, mx]);

  if (failed) {
    return (
      <Text role="alert" size="T300">
        {t('Pages.agentManager.history_failed')}
      </Text>
    );
  }
  if (!requests) {
    return (
      <Text role="status" size="T300" priority="300">
        {t('Pages.agentManager.history_loading')}
      </Text>
    );
  }
  if (requests.length === 0) {
    return (
      <Text size="T300" priority="300">
        {t('Pages.agentManager.history_empty')}
      </Text>
    );
  }
  return (
    <ul className={css.requests}>
      {requests.map(({ execution_id: id, created_at: at, status, usage }) => (
        <li key={id} className={css.request}>
          <span>
            {/* A newer Gateway's status is shown as it came. */}
            {status in STATUS_KEYS ? t(STATUS_KEYS[status]) : status}
          </span>
          <span className={css.note}>
            {[
              ...(typeof usage?.cost_usd === 'number'
                ? [t('Pages.agentManager.cost', { cost: usage.cost_usd.toFixed(6) })]
                : []),
              new Date(at).toLocaleString(i18n.language),
            ].join(' · ')}
          </span>
        </li>
      ))}
    </ul>
  );
}
