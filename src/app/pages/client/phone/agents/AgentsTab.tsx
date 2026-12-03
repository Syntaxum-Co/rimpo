import React from 'react';
import { Box } from 'folds';
import { useTranslation } from 'react-i18next';
import { LargeHeader } from '../chrome';

/** The Agents tab. A placeholder until the agent directory screen lands. */
export function AgentsTab() {
  const { t } = useTranslation();
  return (
    <Box grow="Yes" direction="Column">
      <LargeHeader title={t('Phone.tabs.agents')} />
      <Box grow="Yes" />
    </Box>
  );
}
