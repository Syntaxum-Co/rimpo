import React, { useRef } from 'react';
import { Icon, IconButton, Scroll } from 'folds';
import { Link, useMatch } from 'react-router-dom';
import { Icons } from '../../icons';
import { workspaceNavTheme } from '../../../colors.css';
import rimpoIcon from '../../../../public/rimpo-icon.svg';

import {
  Sidebar,
  SidebarContent,
  SidebarStackSeparator,
  SidebarStack,
  SidebarAvatar,
  SidebarItem,
  SidebarItemTooltip,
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
import { getHomeCreatePath, getSpacesPath } from '../pathUtils';
import { MobileBar, MobileActions } from './home/mobile.css';

function SpacesTab() {
  const path = getSpacesPath();
  const active = !!useMatch(path);
  return (
    <SidebarItem active={active}>
      <SidebarItemTooltip tooltip="Spaces">
        {(ref) => (
          <SidebarAvatar
            as={Link}
            to={path}
            ref={ref}
            aria-label="Spaces"
            aria-current={active ? 'page' : undefined}
          >
            <Icon src={Icons.Space} filled={active} />
          </SidebarAvatar>
        )}
      </SidebarItemTooltip>
    </SidebarItem>
  );
}

export function SidebarNav() {
  const scrollRef = useRef<HTMLDivElement>(null);

  const mobile = useScreenSizeContext() === ScreenSize.Mobile;
  if (mobile) {
    return (
      <nav aria-label="Workspace navigation" className={MobileBar}>
        <div className={MobileActions}>
          <HomeTab />
          <SpacesTab />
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
              <SpacesTab />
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
