import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useMatch } from 'react-router-dom';
import { Icons } from '../../../icons';
import { SidebarItem, SidebarItemTooltip, SidebarNavButton } from '../../../components/sidebar';
import { getTasksPath } from '../../pathUtils';

/** The person's open tasks in every room. The rail has room for the short name. */
export function TasksTab() {
  const { t } = useTranslation();
  const path = getTasksPath();
  const active = !!useMatch(path);
  return (
    <SidebarItem>
      <SidebarItemTooltip tooltip={t('Tasks.mine')}>
        {(ref) => (
          <SidebarNavButton
            as={Link}
            to={path}
            ref={ref}
            icon={Icons.Tasks}
            label={t('Tasks.tab')}
            active={active}
          />
        )}
      </SidebarItemTooltip>
    </SidebarItem>
  );
}
