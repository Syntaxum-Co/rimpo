import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useMatch } from 'react-router-dom';
import { Icons } from '../../../icons';
import { SidebarItem, SidebarItemTooltip, SidebarNavButton } from '../../../components/sidebar';
import { getSpacesPath } from '../../pathUtils';

/** The directory of joined spaces; the spaces themselves follow it on the rail. */
export function SpacesTab() {
  const { t } = useTranslation();
  const path = getSpacesPath();
  const active = !!useMatch(path);
  return (
    <SidebarItem>
      <SidebarItemTooltip tooltip={t('Desktop.shell.spaces')}>
        {(ref) => (
          <SidebarNavButton
            as={Link}
            to={path}
            ref={ref}
            icon={Icons.Space}
            label={t('Desktop.shell.spaces')}
            active={active}
          />
        )}
      </SidebarItemTooltip>
    </SidebarItem>
  );
}
