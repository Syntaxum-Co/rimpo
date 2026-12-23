import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Scroll } from 'folds';
import { workspaceNavTheme } from '../../../colors.css';
import rimpoIcon from '../../../../public/rimpo-icon.svg';

import {
  Sidebar,
  SidebarContent,
  SidebarStackSeparator,
  SidebarStack,
} from '../../components/sidebar';
import {
  AgentsTab,
  SavedTab,
  TasksTab,
  AgendaTab,
  CreateTab,
  DirectTab,
  HomeTab,
  SpaceTabs,
  SpacesTab,
  InboxTab,
  ExploreTab,
  SettingsTab,
  UnverifiedTab,
  SearchTab,
} from './sidebar';

/** The icon rail: the phone tabs' destinations first, then spaces, then Explore and Search. */
export function SidebarNav() {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);

  return (
    <Sidebar as="nav" aria-label={t('Common.navigation')} className={workspaceNavTheme}>
      <SidebarContent
        scrollable={
          <Scroll ref={scrollRef} variant="Background" size="0">
            <SidebarStack>
              <img src={rimpoIcon} alt="Rimpo" width={36} height={36} />
            </SidebarStack>
            <SidebarStack>
              <HomeTab />
              <DirectTab />
              <InboxTab />
              <SavedTab />
              <TasksTab />
              <AgendaTab />
              <AgentsTab />
            </SidebarStack>
            <SidebarStackSeparator />
            <SidebarStack>
              <SpacesTab />
              <SpaceTabs scrollRef={scrollRef} />
              <CreateTab />
            </SidebarStack>
          </Scroll>
        }
        sticky={
          <>
            <SidebarStackSeparator />
            <SidebarStack>
              <ExploreTab />
              <SearchTab />
              <UnverifiedTab />
              <SettingsTab />
            </SidebarStack>
          </>
        }
      />
    </Sidebar>
  );
}
