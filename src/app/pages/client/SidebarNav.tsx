import React, { useRef } from 'react';
import { Icon, IconButton, Icons, Scroll } from 'folds';
import { Link } from 'react-router-dom';
import { workspaceNavTheme } from '../../../colors.css';
import rimpoIcon from '../../../../public/rimpo-icon.svg';

import {
  Sidebar,
  SidebarContent,
  SidebarStackSeparator,
  SidebarStack,
} from '../../components/sidebar';
import {
  DirectTab,
  HomeTab,
  SpaceTabs,
  InboxTab,
  ExploreTab,
  SettingsTab,
  UnverifiedTab,
  SearchTab,
} from './sidebar';
import { CreateTab } from './sidebar/CreateTab';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { getHomeCreatePath } from '../pathUtils';
import { MobileBar, MobileActions, MobileSpaces } from './home/mobile.css';

export function SidebarNav() {
  const scrollRef = useRef<HTMLDivElement>(null);

  const mobile = useScreenSizeContext() === ScreenSize.Mobile;
  if (mobile) {
    return (
      <nav aria-label="Workspace navigation" className={MobileBar}>
        <div ref={scrollRef} className={MobileSpaces}>
          <SpaceTabs scrollRef={scrollRef} />
          <CreateTab mobile />
        </div>
        <div className={MobileActions}>
          <HomeTab />
          <ExploreTab />
          <InboxTab />
          <UnverifiedTab />
          <SettingsTab />
          <IconButton as={Link} to={getHomeCreatePath()} variant="Primary" aria-label="Create room">
            <Icon src={Icons.Plus} />
          </IconButton>
        </div>
      </nav>
    );
  }
  return (
    <Sidebar as="nav" aria-label="Workspace navigation" className={workspaceNavTheme}>
      <SidebarContent
        scrollable={
          <Scroll ref={scrollRef} variant="Background" size="0">
            <SidebarStack>
              <img src={rimpoIcon} alt="Rimpo" width={36} height={36} />
            </SidebarStack>
            <SidebarStack>
              <HomeTab />
              <DirectTab />
            </SidebarStack>
            <SpaceTabs scrollRef={scrollRef} />
            <SidebarStackSeparator />
            <SidebarStack>
              <ExploreTab />
              <CreateTab />
            </SidebarStack>
          </Scroll>
        }
        sticky={
          <>
            <SidebarStackSeparator />
            <SidebarStack>
              <SearchTab />
              <UnverifiedTab />
              <InboxTab />
              <SettingsTab />
            </SidebarStack>
          </>
        }
      />
    </Sidebar>
  );
}
