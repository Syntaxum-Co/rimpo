import React from 'react';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useClientConfig } from '../../../../hooks/useClientConfig';
import { agentManagerAvailable } from '../../../../features/agents/agentManagerApi';
import { AgentManager } from '../../../../features/agents/AgentManager';
import { getAgentsPath } from '../../../pathUtils';
import { TopAppBar } from '../chrome';
import { usePhoneBack } from '../room/PhoneRoom';
import * as css from './agents.css';

/**
 * "Manage agents" on the phone: Cinny's Agent Manager as a pushed full-screen page under a
 * phone app bar, not a centered dialog. The Gateway still decides who may use it.
 */
export function AgentManagerScreen() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const { agentManager } = useClientConfig();
  const back = usePhoneBack(getAgentsPath());
  const available = !!agentManager && agentManagerAvailable(mx, agentManager);

  return (
    <div className={css.screen}>
      <TopAppBar title={t('Phone.agents.manage')} onBack={back} />
      {available && agentManager ? (
        <div className={css.manager}>
          <AgentManager gateway={agentManager} requestClose={back} hideHeader />
        </div>
      ) : (
        <p className={css.groupNote}>{t('Phone.agents.manage_unavailable')}</p>
      )}
    </div>
  );
}
