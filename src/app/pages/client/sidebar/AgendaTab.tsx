import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useMatch } from 'react-router-dom';
import { Icons } from '../../../icons';
import { SidebarItem, SidebarItemTooltip, SidebarNavButton } from '../../../components/sidebar';
import { useCalendarsOffered } from '../../../features/calendar/useCalendars';
import { getAgendaPath } from '../../pathUtils';

/** The person's own calendars, where the workspace's Gateway offers them. */
export function AgendaTab() {
  const { t } = useTranslation();
  const path = getAgendaPath();
  const active = !!useMatch(path);
  const offered = useCalendarsOffered();
  if (!offered) return null;
  return (
    <SidebarItem>
      <SidebarItemTooltip tooltip={t('Calendar.title')}>
        {(ref) => (
          <SidebarNavButton
            as={Link}
            to={path}
            ref={ref}
            icon={Icons.Calendar}
            label={t('Calendar.title')}
            active={active}
          />
        )}
      </SidebarItemTooltip>
    </SidebarItem>
  );
}
