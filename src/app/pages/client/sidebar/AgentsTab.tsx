import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useMatch } from 'react-router-dom';
import { Icons } from '../../../icons';
import { SidebarItem, SidebarItemTooltip, SidebarNavButton } from '../../../components/sidebar';
import { getAgentsPath } from '../../pathUtils';

export function AgentsTab() {
  const { t } = useTranslation();
  const path = getAgentsPath();
  const active = !!useMatch(path);
  return (
    <SidebarItem>
      <SidebarItemTooltip tooltip={t('Desktop.shell.agents')}>
        {(ref) => (
          <SidebarNavButton
            as={Link}
            to={path}
            ref={ref}
            icon={Icons.Bot}
            label={t('Desktop.shell.agents')}
            active={active}
          />
        )}
      </SidebarItemTooltip>
    </SidebarItem>
  );
}
