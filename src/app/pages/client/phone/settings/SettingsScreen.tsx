import React from 'react';
import { Box } from 'folds';
import { useLocation, useNavigate } from 'react-router-dom';
import { getHomePath } from '../../../pathUtils';
import { TopAppBar } from '../chrome';

/** Profile & settings. A placeholder until the settings screens land. */
export function SettingsScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  // A cold deep link has no entry below it to go back to.
  const handleBack = () =>
    location.key === 'default' ? navigate(getHomePath(), { replace: true }) : navigate(-1);
  return (
    <Box grow="Yes" direction="Column">
      <TopAppBar title="Settings" onBack={handleBack} />
      <Box grow="Yes" />
    </Box>
  );
}
