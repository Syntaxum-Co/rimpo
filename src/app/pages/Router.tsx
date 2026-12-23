import React from 'react';
import {
  Navigate,
  Outlet,
  Route,
  createBrowserRouter,
  createHashRouter,
  createRoutesFromElements,
  redirect,
} from 'react-router-dom';

import { ClientConfig } from '../hooks/useClientConfig';
import { AuthLayout, Login, Register, ResetPassword } from './auth';
import {
  DIRECT_PATH,
  EXPLORE_PATH,
  HOME_PATH,
  LOGIN_PATH,
  INBOX_PATH,
  REGISTER_PATH,
  RESET_PASSWORD_PATH,
  SPACE_PATH,
  SPACES_PATH,
  _CREATE_PATH,
  _FEATURED_PATH,
  _INVITES_PATH,
  _JOIN_PATH,
  _LOBBY_PATH,
  _NOTIFICATIONS_PATH,
  _ROOM_INFO_PATH,
  _ROOM_SETTINGS_PATH,
  _ROOM_ROLES_PATH,
  _SPACE_ROLES_PATH,
  _ROOM_THREAD_PATH,
  _ROOM_PATH,
  _SEARCH_PATH,
  _SERVER_PATH,
  CREATE_PATH,
  AGENTS_PATH,
  AGENTS_MANAGE_PATH,
  AGENTS_MANAGE_NEW_PATH,
  AGENTS_MANAGE_AGENT_PATH,
  AGENT_PATH,
  DAY_NOTE_PATH,
  DAY_PATH,
  SAVED_PATH,
  TASKS_PATH,
  AGENDA_PATH,
  SETTINGS_PATH,
  SETTINGS_SECTION_PATH,
  VERIFY_DEVICE_PATH,
} from './paths';
import {
  getAppPathFromHref,
  getExploreFeaturedPath,
  getExplorePath,
  getHomePath,
  getInboxNotificationsPath,
  getDayAgendaPath,
  getDaySavedPath,
  getDayTasksPath,
  getLoginPath,
  getOriginBaseUrl,
  getSpaceLobbyPath,
} from './pathUtils';
import { ClientBindAtoms, ClientLayout, ClientRoot } from './client';
import { HomeRouteRoomProvider } from './client/home/RoomProvider';
import { DirectRouteRoomProvider } from './client/direct/RoomProvider';
import { RouteSpaceProvider } from './client/space/SpaceProvider';
import { SpaceRouteRoomProvider } from './client/space/RoomProvider';
import { setAfterLoginRedirectPath } from './afterLoginRedirectPath';
import { NotFound } from './NotFound';
import { RoomAddress, SettingsAddress } from './client/PhoneAddresses';
import { SettingsPages } from '../features/settings/settingsPages';
import { PageRoot } from '../components/page';
import { ScreenSize } from '../hooks/useScreenSize';
import { MobileFriendlyPageNav, MobileFriendlyClientNav } from './MobileFriendly';
import { ClientInitStorageAtom } from './client/ClientInitStorageAtom';
import { ClientNonUIFeatures } from './client/ClientNonUIFeatures';
import { AuthRouteThemeManager, UnAuthRouteThemeManager } from './ThemeManager';
import { ReceiveSelfDeviceVerification } from '../components/DeviceVerification';
import { AutoRestoreBackupOnVerification } from '../components/BackupRestore';
import { ClientRoomsNotificationPreferences } from './client/ClientRoomsNotificationPreferences';
import { getFallbackSession } from '../state/sessions';
import { CallStatusRenderer } from './CallStatusRenderer';
import { CallEmbedProvider } from '../components/CallEmbedProvider';
import { Conversations } from './client/phone/conversations/Conversations';
import { PhoneDirect } from './client/phone/direct/Direct';
import {
  Activity,
  ActivityRedirect,
  AgentDetail,
  AgentEditor,
  AgentsScreen,
  CreateRoom,
  JoinCreateSpace,
  ManageAgents,
  NewMessage,
  PhoneExplore,
  PhoneRoom,
  PhoneSearch,
  PhoneSettings,
  PhoneThread,
  PhoneIncomingCall,
  ProtectDevice,
  RoomInfo,
  RoomSettings,
  RoomRoles,
  SpaceRoles,
  DayScreen,
  SpaceLobby,
} from './client/phone/lazyScreens';
import {
  IncomingCallDialog,
  Create,
  CreateRoomModalRenderer,
  CreateSpaceModalRenderer,
  Direct,
  Agents,
  DirectCreate,
  DirectHome,
  Explore,
  FeaturedRooms,
  Home,
  HomeCreateRoom,
  HomeSearch,
  ActivityPane,
  ActivityStart,
  Inbox,
  Lobby,
  MyDay,
  preloadDesktopScreens,
  PublicRooms,
  Room,
  RoomSettingsRenderer,
  SearchModalRenderer,
  SidebarNav,
  Space,
  SpaceSearch,
  Spaces,
  SpaceSettingsRenderer,
  UserRoomProfileRenderer,
  WelcomePage,
} from './client/desktopScreens';
import { PhoneUserProfileRenderer } from './client/phone/profile/UserProfileSheet';
import { IncomingVerificationSheet } from './client/phone/verify/IncomingVerificationSheet';

export const createRouter = (clientConfig: ClientConfig, screenSize: ScreenSize) => {
  const { hashRouter } = clientConfig;
  const mobile = screenSize === ScreenSize.Mobile;
  // Desktop pages are split out of the entry chunk for phones; fetch them alongside it.
  if (!mobile) preloadDesktopScreens();
  // Addresses only phones have a screen for lead to the desktop's own place for the same thing.
  const agentsPage = <Navigate to={AGENTS_PATH} replace />;
  const roomAddresses = mobile
    ? null
    : [_ROOM_INFO_PATH, _ROOM_THREAD_PATH, _ROOM_SETTINGS_PATH, _ROOM_ROLES_PATH].map((path) => (
        <Route key={path} path={path} element={<RoomAddress />} />
      ));

  const routes = createRoutesFromElements(
    <Route>
      <Route
        index
        loader={() => {
          if (getFallbackSession()) return redirect(getHomePath());
          const afterLoginPath = getAppPathFromHref(getOriginBaseUrl(), window.location.href);
          if (afterLoginPath) setAfterLoginRedirectPath(afterLoginPath);
          return redirect(getLoginPath());
        }}
      />
      <Route
        loader={() => {
          if (getFallbackSession()) {
            return redirect(getHomePath());
          }

          return null;
        }}
        element={
          <>
            <AuthLayout />
            <UnAuthRouteThemeManager />
          </>
        }
      >
        <Route path={LOGIN_PATH} element={<Login />} />
        <Route
          path={REGISTER_PATH}
          loader={() => (clientConfig.allowRegistration === true ? null : redirect(getLoginPath()))}
          element={<Register />}
        />
        <Route path={RESET_PASSWORD_PATH} element={<ResetPassword />} />
      </Route>

      <Route
        loader={() => {
          const session = getFallbackSession();
          if (!session) {
            const afterLoginPath = getAppPathFromHref(
              getOriginBaseUrl(hashRouter),
              window.location.href
            );
            if (afterLoginPath) setAfterLoginRedirectPath(afterLoginPath);
            return redirect(getLoginPath());
          }
          return null;
        }}
        element={
          <AuthRouteThemeManager>
            <ClientRoot>
              <ClientInitStorageAtom>
                <ClientRoomsNotificationPreferences>
                  <ClientBindAtoms>
                    <ClientNonUIFeatures>
                      <CallEmbedProvider
                        IncomingPresenter={mobile ? PhoneIncomingCall : IncomingCallDialog}
                      >
                        <ClientLayout
                          nav={
                            <MobileFriendlyClientNav>
                              <SidebarNav />
                            </MobileFriendlyClientNav>
                          }
                        >
                          <Outlet />
                        </ClientLayout>
                        <CallStatusRenderer />
                      </CallEmbedProvider>
                      {mobile ? (
                        // Phones open profiles in a sheet; the desktop modals have no phone
                        // entry point (each has a native screen instead).
                        <PhoneUserProfileRenderer />
                      ) : (
                        <>
                          <SearchModalRenderer />
                          <UserRoomProfileRenderer />
                          <CreateRoomModalRenderer />
                          <CreateSpaceModalRenderer />
                          <RoomSettingsRenderer />
                          <SpaceSettingsRenderer />
                        </>
                      )}
                      <ReceiveSelfDeviceVerification
                        Presenter={mobile ? IncomingVerificationSheet : undefined}
                      />
                      <AutoRestoreBackupOnVerification />
                    </ClientNonUIFeatures>
                  </ClientBindAtoms>
                </ClientRoomsNotificationPreferences>
              </ClientInitStorageAtom>
            </ClientRoot>
          </AuthRouteThemeManager>
        }
      >
        <Route
          path={HOME_PATH}
          element={
            <PageRoot
              workspace
              nav={
                <MobileFriendlyPageNav path={HOME_PATH}>
                  {mobile ? <Conversations /> : <Home />}
                </MobileFriendlyPageNav>
              }
            >
              <Outlet />
            </PageRoot>
          }
        >
          {mobile ? null : <Route index element={<WelcomePage />} />}
          <Route
            path={_CREATE_PATH}
            element={mobile ? <CreateRoom kind="room" /> : <HomeCreateRoom />}
          />
          <Route path={_JOIN_PATH} loader={() => redirect(getExplorePath())} element={null} />
          <Route path={_SEARCH_PATH} element={mobile ? <PhoneSearch /> : <HomeSearch />} />
          {roomAddresses}
          {mobile && (
            <Route
              path={_ROOM_INFO_PATH}
              element={
                <HomeRouteRoomProvider>
                  <RoomInfo />
                </HomeRouteRoomProvider>
              }
            />
          )}
          {mobile && (
            <Route
              path={_ROOM_THREAD_PATH}
              element={
                <HomeRouteRoomProvider>
                  <PhoneThread />
                </HomeRouteRoomProvider>
              }
            />
          )}
          {mobile && (
            <Route
              path={_ROOM_SETTINGS_PATH}
              element={
                <HomeRouteRoomProvider>
                  <RoomSettings />
                </HomeRouteRoomProvider>
              }
            />
          )}
          {mobile && (
            <Route
              path={_ROOM_ROLES_PATH}
              element={
                <HomeRouteRoomProvider>
                  <RoomRoles />
                </HomeRouteRoomProvider>
              }
            />
          )}
          <Route
            path={_ROOM_PATH}
            element={
              <HomeRouteRoomProvider>{mobile ? <PhoneRoom /> : <Room />}</HomeRouteRoomProvider>
            }
          />
        </Route>
        <Route
          path={DIRECT_PATH}
          element={
            <PageRoot
              workspace
              nav={
                <MobileFriendlyPageNav path={DIRECT_PATH}>
                  {mobile ? <PhoneDirect /> : <Direct />}
                </MobileFriendlyPageNav>
              }
            >
              <Outlet />
            </PageRoot>
          }
        >
          {mobile ? null : <Route index element={<DirectHome />} />}
          <Route path={_CREATE_PATH} element={mobile ? <NewMessage /> : <DirectCreate />} />
          {roomAddresses}
          {mobile && (
            <Route
              path={_ROOM_INFO_PATH}
              element={
                <DirectRouteRoomProvider>
                  <RoomInfo />
                </DirectRouteRoomProvider>
              }
            />
          )}
          {mobile && (
            <Route
              path={_ROOM_THREAD_PATH}
              element={
                <DirectRouteRoomProvider>
                  <PhoneThread />
                </DirectRouteRoomProvider>
              }
            />
          )}
          {mobile && (
            <Route
              path={_ROOM_SETTINGS_PATH}
              element={
                <DirectRouteRoomProvider>
                  <RoomSettings />
                </DirectRouteRoomProvider>
              }
            />
          )}
          {mobile && (
            <Route
              path={_ROOM_ROLES_PATH}
              element={
                <DirectRouteRoomProvider>
                  <RoomRoles />
                </DirectRouteRoomProvider>
              }
            />
          )}
          <Route
            path={_ROOM_PATH}
            element={
              <DirectRouteRoomProvider>{mobile ? <PhoneRoom /> : <Room />}</DirectRouteRoomProvider>
            }
          />
        </Route>
        <Route path={SPACES_PATH} element={mobile ? <JoinCreateSpace /> : <Spaces />} />
        <Route
          path={SPACE_PATH}
          element={
            <RouteSpaceProvider>
              <PageRoot
                workspace
                nav={
                  <MobileFriendlyPageNav path={SPACE_PATH}>
                    {mobile ? <Conversations /> : <Space />}
                  </MobileFriendlyPageNav>
                }
              >
                <Outlet />
              </PageRoot>
            </RouteSpaceProvider>
          }
        >
          {mobile ? null : (
            <Route
              index
              loader={({ params }) => {
                const { spaceIdOrAlias } = params;
                if (spaceIdOrAlias) {
                  return redirect(getSpaceLobbyPath(spaceIdOrAlias));
                }
                return null;
              }}
              element={<WelcomePage />}
            />
          )}
          <Route path={_LOBBY_PATH} element={mobile ? <SpaceLobby /> : <Lobby />} />
          <Route
            path={_SPACE_ROLES_PATH}
            element={mobile ? <SpaceRoles /> : <Navigate to={`../${_LOBBY_PATH}`} replace />}
          />
          <Route path={_SEARCH_PATH} element={mobile ? <PhoneSearch /> : <SpaceSearch />} />
          {roomAddresses}
          {mobile && (
            <Route
              path={_ROOM_INFO_PATH}
              element={
                <SpaceRouteRoomProvider>
                  <RoomInfo />
                </SpaceRouteRoomProvider>
              }
            />
          )}
          {mobile && (
            <Route
              path={_ROOM_THREAD_PATH}
              element={
                <SpaceRouteRoomProvider>
                  <PhoneThread />
                </SpaceRouteRoomProvider>
              }
            />
          )}
          {mobile && (
            <Route
              path={_ROOM_SETTINGS_PATH}
              element={
                <SpaceRouteRoomProvider>
                  <RoomSettings />
                </SpaceRouteRoomProvider>
              }
            />
          )}
          {mobile && (
            <Route
              path={_ROOM_ROLES_PATH}
              element={
                <SpaceRouteRoomProvider>
                  <RoomRoles />
                </SpaceRouteRoomProvider>
              }
            />
          )}
          <Route
            path={_ROOM_PATH}
            element={
              <SpaceRouteRoomProvider>{mobile ? <PhoneRoom /> : <Room />}</SpaceRouteRoomProvider>
            }
          />
        </Route>
        {mobile ? (
          <Route path={EXPLORE_PATH}>
            <Route index element={<PhoneExplore />} />
            <Route path={_FEATURED_PATH} element={<PhoneExplore />} />
            <Route path={_SERVER_PATH} element={<PhoneExplore />} />
          </Route>
        ) : (
          <Route
            path={EXPLORE_PATH}
            element={
              <PageRoot
                workspace
                nav={
                  <MobileFriendlyPageNav path={EXPLORE_PATH}>
                    <Explore />
                  </MobileFriendlyPageNav>
                }
              >
                <Outlet />
              </PageRoot>
            }
          >
            <Route
              index
              loader={() => redirect(getExploreFeaturedPath())}
              element={<WelcomePage />}
            />
            <Route path={_FEATURED_PATH} element={<FeaturedRooms />} />
            <Route path={_SERVER_PATH} element={<PublicRooms />} />
          </Route>
        )}
        <Route path={CREATE_PATH} element={mobile ? <CreateRoom kind="space" /> : <Create />} />
        {mobile ? (
          <Route path={INBOX_PATH}>
            <Route index element={<Activity />} />
            <Route path={_NOTIFICATIONS_PATH} element={<ActivityRedirect filter="mentions" />} />
            <Route path={_INVITES_PATH} element={<ActivityRedirect filter="invites" />} />
          </Route>
        ) : (
          <Route
            path={INBOX_PATH}
            element={
              <PageRoot workspace nav={<Inbox />}>
                <Outlet />
              </PageRoot>
            }
          >
            <Route
              index
              loader={() => redirect(getInboxNotificationsPath())}
              element={<WelcomePage />}
            />
            {[_NOTIFICATIONS_PATH, _INVITES_PATH].map((path) => (
              <Route key={path} path={path}>
                <Route index element={<ActivityStart />} />
                <Route
                  path={_ROOM_PATH}
                  element={
                    <ActivityPane>
                      <Room />
                    </ActivityPane>
                  }
                />
              </Route>
            ))}
          </Route>
        )}
        {/* One route, so going from one view of the day to another keeps what is around them. */}
        <Route path={DAY_PATH} element={mobile ? <DayScreen /> : <MyDay />}>
          <Route index element={null} />
          {/* Named, as the splat alone ranks below the address of a room. */}
          <Route path={DAY_NOTE_PATH} element={null} />
          <Route path="*" element={null} />
        </Route>
        <Route path={SAVED_PATH} loader={() => redirect(getDaySavedPath())} element={null} />
        <Route path={TASKS_PATH} loader={() => redirect(getDayTasksPath())} element={null} />
        <Route path={AGENDA_PATH} loader={() => redirect(getDayAgendaPath())} element={null} />
        <Route path={AGENTS_PATH} element={mobile ? <AgentsScreen /> : <Agents />} />
        <Route path={AGENTS_MANAGE_PATH} element={mobile ? <ManageAgents /> : agentsPage} />
        <Route path={AGENTS_MANAGE_NEW_PATH} element={mobile ? <AgentEditor /> : agentsPage} />
        <Route path={AGENTS_MANAGE_AGENT_PATH} element={mobile ? <AgentEditor /> : agentsPage} />
        <Route path={AGENT_PATH} element={mobile ? <AgentDetail /> : agentsPage} />
        <Route path={SETTINGS_PATH} element={mobile ? <PhoneSettings /> : <SettingsAddress />} />
        <Route
          path={SETTINGS_SECTION_PATH}
          element={mobile ? <PhoneSettings /> : <SettingsAddress />}
        />
        <Route
          path={VERIFY_DEVICE_PATH}
          element={
            mobile ? <ProtectDevice /> : <SettingsAddress section={SettingsPages.DevicesPage} />
          }
        />
      </Route>
      <Route
        path="/*"
        element={
          <>
            <NotFound />
            <UnAuthRouteThemeManager />
          </>
        }
      />
    </Route>
  );

  if (hashRouter?.enabled) {
    return createHashRouter(routes, { basename: hashRouter.basename });
  }
  return createBrowserRouter(routes, {
    basename: import.meta.env.BASE_URL,
  });
};
