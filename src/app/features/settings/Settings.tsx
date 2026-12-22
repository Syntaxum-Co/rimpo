import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Avatar,
  Box,
  Button,
  config,
  Icon,
  IconButton,
  IconSrc,
  MenuItem,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Text,
  toRem,
} from 'folds';
import FocusTrap from 'focus-trap-react';
import { Icons } from '../../icons';
import { Appearance } from './appearance';
import { Messages } from './messages';
import { PageNav, PageNavContent, PageNavHeader, PageRoot } from '../../components/page';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { Account } from './account';
import { useUserProfile } from '../../hooks/useUserProfile';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../utils/matrix';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { UserAvatar } from '../../components/user-avatar';
import { nameInitials } from '../../utils/common';
import { Notifications } from './notifications';
import { Devices } from './devices';
import { EmojisStickers } from './emojis-stickers';
import { DeveloperTools } from './developer-tools';
import { About } from './about';
import { UseStateProvider } from '../../components/UseStateProvider';
import { stopPropagation } from '../../utils/keyboard';
import { LogoutDialog } from '../../components/LogoutDialog';
import { useGuardedLeave } from '../../hooks/useLeaveGuard';
import { useClientConfig } from '../../hooks/useClientConfig';
import { AgentManager } from '../agents/AgentManager';
import { agentManagerAvailable } from '../agents/agentManagerApi';

export enum SettingsPages {
  AccountPage = 'account',
  NotificationPage = 'notifications',
  AppearancePage = 'appearance',
  DevicesPage = 'devices',
  AboutPage = 'about',
  MessagesPage = 'messages',
  EmojisStickersPage = 'emojis',
  AgentsPage = 'agents',
  DeveloperToolsPage = 'developer',
}

type SettingsMenuItem = {
  page: SettingsPages;
  /** A translation key. */
  name: string;
  icon: IconSrc;
};

/** The sections the phone has too, with the same names, icons and order. */
const SHARED_ITEMS: SettingsMenuItem[] = [
  { page: SettingsPages.AccountPage, name: 'Phone.settings.account', icon: Icons.User },
  { page: SettingsPages.NotificationPage, name: 'Phone.settings.notifications', icon: Icons.Bell },
  { page: SettingsPages.AppearancePage, name: 'Phone.settings.appearance', icon: Icons.Palette },
  { page: SettingsPages.DevicesPage, name: 'Phone.settings.devices', icon: Icons.ShieldCheck },
  { page: SettingsPages.AboutPage, name: 'Phone.settings.about', icon: Icons.Info },
];

const AGENTS_ITEM: SettingsMenuItem = {
  page: SettingsPages.AgentsPage,
  name: 'Phone.settings.agents',
  icon: Icons.Bot,
};

/** What only a desktop needs, after the shared sections. */
const DESKTOP_ITEMS: SettingsMenuItem[] = [
  {
    page: SettingsPages.MessagesPage,
    name: 'Phone.settings.messages_section',
    icon: Icons.MessageCircle,
  },
  { page: SettingsPages.EmojisStickersPage, name: 'Pages.settings.emojis', icon: Icons.Smile },
  {
    page: SettingsPages.DeveloperToolsPage,
    name: 'Pages.settings.developer',
    icon: Icons.Terminal,
  },
];

type SettingsProps = {
  initialPage?: SettingsPages;
  requestClose: () => void;
};
export function Settings({ initialPage, requestClose }: SettingsProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const userId = mx.getUserId()!;
  const profile = useUserProfile(userId);
  const displayName = profile.displayName ?? getMxIdLocalPart(userId) ?? userId;
  const avatarUrl = profile.avatarUrl
    ? mxcUrlToHttp(mx, profile.avatarUrl, useAuthentication, 96, 96, 'crop') ?? undefined
    : undefined;

  const screenSize = useScreenSizeContext();
  const [activePage, setActivePage] = useState<SettingsPages | undefined>(
    initialPage ?? (screenSize === ScreenSize.Mobile ? undefined : SettingsPages.AccountPage)
  );
  const leave = useGuardedLeave();
  const { agentManager } = useClientConfig();
  const showAgentManager = agentManager && agentManagerAvailable(mx, agentManager);
  const groups = [SHARED_ITEMS, showAgentManager ? [AGENTS_ITEM, ...DESKTOP_ITEMS] : DESKTOP_ITEMS];

  const handlePageRequestClose = () => {
    if (screenSize === ScreenSize.Mobile) {
      setActivePage(undefined);
      return;
    }
    requestClose();
  };

  return (
    <PageRoot
      nav={
        screenSize === ScreenSize.Mobile && activePage !== undefined ? undefined : (
          <PageNav size="300">
            <PageNavHeader outlined={false}>
              <Box grow="Yes" gap="200">
                <Avatar size="200" radii="Pill">
                  <UserAvatar
                    userId={userId}
                    src={avatarUrl}
                    renderFallback={() => <Text size="H6">{nameInitials(displayName)}</Text>}
                  />
                </Avatar>
                <Text size="H4" truncate>
                  {t('Phone.settings.title')}
                </Text>
              </Box>
              <Box shrink="No">
                {screenSize === ScreenSize.Mobile && (
                  <IconButton onClick={requestClose} variant="Background">
                    <Icon src={Icons.Cross} />
                  </IconButton>
                )}
              </Box>
            </PageNavHeader>
            <Box grow="Yes" direction="Column">
              <PageNavContent>
                <Box grow="Yes" direction="Column" gap="400">
                  {groups.map((items) => (
                    <div key={items[0].page}>
                      {items.map((item) => (
                        <MenuItem
                          key={item.page}
                          variant="Background"
                          radii="300"
                          aria-pressed={activePage === item.page}
                          style={{
                            height: 'auto',
                            minHeight: toRem(40),
                            paddingBlock: config.space.S100,
                          }}
                          before={<Icon src={item.icon} size="100" />}
                          onClick={() =>
                            item.page !== activePage && leave(() => setActivePage(item.page))
                          }
                        >
                          <Text
                            style={{
                              fontWeight:
                                activePage === item.page ? config.fontWeight.W600 : undefined,
                              wordBreak: 'keep-all',
                            }}
                            size="T300"
                          >
                            {t(item.name)}
                          </Text>
                        </MenuItem>
                      ))}
                    </div>
                  ))}
                </Box>
              </PageNavContent>
              <Box style={{ padding: config.space.S200 }} shrink="No" direction="Column">
                <UseStateProvider initial={false}>
                  {(logout, setLogout) => (
                    <>
                      <Button
                        size="300"
                        variant="Critical"
                        fill="None"
                        radii="300"
                        before={<Icon src={Icons.LogOut} size="100" />}
                        onClick={() => setLogout(true)}
                      >
                        <Text size="B400">{t('Phone.settings.sign_out')}</Text>
                      </Button>
                      {logout && (
                        <Overlay open backdrop={<OverlayBackdrop />}>
                          <OverlayCenter>
                            <FocusTrap
                              focusTrapOptions={{
                                onDeactivate: () => setLogout(false),
                                clickOutsideDeactivates: true,
                                escapeDeactivates: stopPropagation,
                              }}
                            >
                              <LogoutDialog handleClose={() => setLogout(false)} />
                            </FocusTrap>
                          </OverlayCenter>
                        </Overlay>
                      )}
                    </>
                  )}
                </UseStateProvider>
              </Box>
            </Box>
          </PageNav>
        )
      }
    >
      {activePage === SettingsPages.AppearancePage && (
        <Appearance requestClose={handlePageRequestClose} />
      )}
      {activePage === SettingsPages.MessagesPage && (
        <Messages requestClose={handlePageRequestClose} />
      )}
      {activePage === SettingsPages.AccountPage && (
        <Account requestClose={handlePageRequestClose} />
      )}
      {activePage === SettingsPages.NotificationPage && (
        <Notifications requestClose={handlePageRequestClose} />
      )}
      {activePage === SettingsPages.DevicesPage && (
        <Devices requestClose={handlePageRequestClose} />
      )}
      {activePage === SettingsPages.EmojisStickersPage && (
        <EmojisStickers requestClose={handlePageRequestClose} />
      )}
      {activePage === SettingsPages.DeveloperToolsPage && (
        <DeveloperTools requestClose={handlePageRequestClose} />
      )}
      {activePage === SettingsPages.AgentsPage && showAgentManager && (
        <AgentManager gateway={agentManager} requestClose={handlePageRequestClose} />
      )}
      {activePage === SettingsPages.AboutPage && <About requestClose={handlePageRequestClose} />}
    </PageRoot>
  );
}
