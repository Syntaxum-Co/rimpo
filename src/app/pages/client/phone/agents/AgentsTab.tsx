import React from 'react';
import { Box } from 'folds';
import { TopAppBar } from '../chrome';

/** The Agents tab. A placeholder until the agent directory screen lands. */
export function AgentsTab() {
  return (
    <Box grow="Yes" direction="Column">
      <TopAppBar title="Agents" />
      <Box grow="Yes" />
    </Box>
  );
}
