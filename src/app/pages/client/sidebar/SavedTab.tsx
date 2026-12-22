import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useMatch } from 'react-router-dom';
import { Icons } from '../../../icons';
import { SidebarItem, SidebarItemTooltip, SidebarNavButton } from '../../../components/sidebar';
import { getSavedPath } from '../../pathUtils';

/** Messages kept for later. The rail has room for the short name; the tooltip has it all. */
export function SavedTab() {
  const { t } = useTranslation();
  const path = getSavedPath();
  const active = !!useMatch(path);
  return (
    <SidebarItem>
      <SidebarItemTooltip tooltip={t('Desktop.shell.saved_messages')}>
        {(ref) => (
          <SidebarNavButton
            as={Link}
            to={path}
            ref={ref}
            icon={Icons.Bookmark}
            label={t('Desktop.shell.saved')}
            active={active}
          />
        )}
      </SidebarItemTooltip>
    </SidebarItem>
  );
}
