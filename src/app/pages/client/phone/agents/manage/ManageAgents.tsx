import React, { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../../icons';
import { useMatrixClient } from '../../../../../hooks/useMatrixClient';
import { AgentManagerConfig, useClientConfig } from '../../../../../hooks/useClientConfig';
import {
  agentManagerAvailable,
  ManagedAgent,
} from '../../../../../features/agents/agentManagerApi';
import { gatewayFailure } from '../../../../../features/agents/managedAgent';
import { useManagedAgents } from '../../../../../features/agents/useManagedAgents';
import {
  getAgentsManageAgentPath,
  getAgentsManageNewPath,
  getAgentsPath,
} from '../../../../pathUtils';
import { EmptyState, FormScreen, ListRow, TopAppBarAction } from '../../chrome';
import * as formCss from '../../chrome/forms.css';
import { usePhoneBack } from '../../hooks/usePhoneBack';
import { keepOpener } from '../../tabs';
import { AgentAvatar, AiTag, SubtitleWithCount } from '../AgentsScreen';
import * as agentsCss from '../agents.css';
import * as listCss from '../../conversations/conversations.css';
import * as css from './manage.css';

/** The manager's agent in the shape the avatar takes. */
export const avatarOf = (agent: ManagedAgent) => ({
  name: agent.name || agent.id,
  matrixUserId: agent.matrix_user_id,
  roomIdsHere: Object.keys(agent.rooms),
});

function ManagedAgentRow({ agent, onOpen }: { agent: ManagedAgent; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <ListRow
      leading={<AgentAvatar agent={avatarOf(agent)} size={48} />}
      title={
        <span className={agentsCss.nameLine}>
          <span className={agentsCss.name}>{agent.name || agent.id}</span>
          <AiTag />
          {!agent.enabled && <span className={css.offTag}>{t('Phone.manage.off')}</span>}
        </span>
      }
      subtitle={
        <SubtitleWithCount
          text={agent.model}
          count={t('Phone.agents.rooms', { count: Object.keys(agent.rooms).length })}
        />
      }
      onClick={onOpen}
    />
  );
}

function AgentList({ gateway }: { gateway: AgentManagerConfig }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // The manager's screens keep the tab that opened Agents.
  const opener = { state: keepOpener(useLocation().state) };
  const back = usePhoneBack(getAgentsPath());
  const { agents, error, reload } = useManagedAgents(gateway);

  let content: ReactNode;
  if (!agents && error) {
    const forbidden = gatewayFailure(error) === 'forbidden';
    content = (
      <div role="alert" className={formCss.state}>
        <span>{t(forbidden ? 'Phone.manage.load_forbidden' : 'Phone.manage.load_failed')}</span>
        {!forbidden && (
          <button type="button" className={listCss.flatButton} onClick={reload}>
            {t('Phone.common.try_again')}
          </button>
        )}
      </div>
    );
  } else if (!agents) {
    content = (
      <p role="status" className={formCss.state}>
        {t('Phone.manage.loading')}
      </p>
    );
  } else if (agents.length === 0) {
    content = (
      <EmptyState
        icon={Icons.Bot}
        title={t('Phone.manage.empty_title')}
        text={t('Phone.manage.empty_text')}
        action={{
          label: t('Phone.manage.new'),
          onClick: () => navigate(getAgentsManageNewPath(), opener),
        }}
      />
    );
  } else {
    content = (
      <div className={agentsCss.rows}>
        {agents.map((agent) => (
          <ManagedAgentRow
            key={agent.id}
            agent={agent}
            onOpen={() => navigate(getAgentsManageAgentPath(agent.id), opener)}
          />
        ))}
      </div>
    );
  }

  return (
    <FormScreen
      title={t('Phone.agents.manage')}
      onBack={back}
      actions={
        agents && (
          <TopAppBarAction
            icon={Icons.Plus}
            label={t('Phone.manage.new')}
            onClick={() => navigate(getAgentsManageNewPath(), opener)}
          />
        )
      }
    >
      {content}
    </FormScreen>
  );
}

/**
 * "Manage agents" on the phone: the workspace's agents from the Gateway's admin API, each
 * opening its editor, and "New agent" in the app bar. The Gateway decides who may use it.
 */
export function ManageAgents() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const { agentManager } = useClientConfig();
  const back = usePhoneBack(getAgentsPath());

  if (!agentManager || !agentManagerAvailable(mx, agentManager)) {
    return (
      <FormScreen title={t('Phone.agents.manage')} onBack={back}>
        <EmptyState
          icon={Icons.Bot}
          title={t('Phone.agents.manage_unavailable')}
          text={t('Pages.agents.manage_unavailable_text')}
        />
      </FormScreen>
    );
  }
  return <AgentList gateway={agentManager} />;
}
