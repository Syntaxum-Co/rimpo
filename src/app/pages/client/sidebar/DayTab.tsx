import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useMatch } from 'react-router-dom';
import { Icons } from '../../../icons';
import { SidebarItem, SidebarItemTooltip, SidebarNavButton } from '../../../components/sidebar';
import { DAY_PATH } from '../../paths';
import { getDayPath } from '../../pathUtils';

/** The person's own things: day, tasks, calendar, notes and saved messages. */
export function DayTab() {
  const { t } = useTranslation();
  const active = !!useMatch({ path: DAY_PATH, end: false });
  return (
    <SidebarItem>
      <SidebarItemTooltip tooltip={t('Phone.tabs.day')}>
        {(ref) => (
          <SidebarNavButton
            as={Link}
            to={getDayPath()}
            ref={ref}
            icon={Icons.Day}
            label={t('Phone.tabs.day')}
            active={active}
          />
        )}
      </SidebarItemTooltip>
    </SidebarItem>
  );
}
