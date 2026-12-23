import { lazyNamed } from '../../utils/lazyNamed';

// Desktop pages, modals and the sidebar load on demand, so a phone never parses them. On desktop
// the router preloads them right away (preloadDesktopScreens), in parallel with the client
// start, so they are ready by the time the first page renders.
export const Home = lazyNamed(() => import('./home/Home'), 'Home');
export const HomeSearch = lazyNamed(() => import('./home/Search'), 'HomeSearch');
export const HomeCreateRoom = lazyNamed(() => import('./home/CreateRoom'), 'HomeCreateRoom');
export const Direct = lazyNamed(() => import('./direct/Direct'), 'Direct');
export const DirectCreate = lazyNamed(() => import('./direct/DirectCreate'), 'DirectCreate');
export const DirectHome = lazyNamed(() => import('./direct/DirectHome'), 'DirectHome');
export const Agents = lazyNamed(() => import('./agents/Agents'), 'Agents');
export const Space = lazyNamed(() => import('./space/Space'), 'Space');
export const SpaceSearch = lazyNamed(() => import('./space/Search'), 'SpaceSearch');
export const Spaces = lazyNamed(() => import('./space/Spaces'), 'Spaces');
export const Explore = lazyNamed(() => import('./explore/Explore'), 'Explore');
export const FeaturedRooms = lazyNamed(() => import('./explore/Featured'), 'FeaturedRooms');
export const PublicRooms = lazyNamed(() => import('./explore/Server'), 'PublicRooms');
export const Inbox = lazyNamed(() => import('./inbox/Inbox'), 'Inbox');
export const MyTasks = lazyNamed(() => import('../../features/tasks/MyTasks'), 'MyTasks');
export const Agenda = lazyNamed(() => import('../../features/calendar/Agenda'), 'Agenda');
export const SavedMessages = lazyNamed(
  () => import('../../features/room/saved/SavedMessages'),
  'SavedMessages'
);
export const ActivityPane = lazyNamed(() => import('./inbox/ActivityPane'), 'ActivityPane');
export const ActivityStart = lazyNamed(() => import('./inbox/ActivityPane'), 'ActivityStart');
export const Create = lazyNamed(() => import('./create/Create'), 'Create');
export const WelcomePage = lazyNamed(() => import('./WelcomePage'), 'WelcomePage');
export const SidebarNav = lazyNamed(() => import('./SidebarNav'), 'SidebarNav');
export const Room = lazyNamed(() => import('../../features/room/Room'), 'Room');
export const Lobby = lazyNamed(() => import('../../features/lobby/Lobby'), 'Lobby');
export const SearchModalRenderer = lazyNamed(
  () => import('../../features/search/Search'),
  'SearchModalRenderer'
);
export const UserRoomProfileRenderer = lazyNamed(
  () => import('../../components/UserRoomProfileRenderer'),
  'UserRoomProfileRenderer'
);
export const CreateRoomModalRenderer = lazyNamed(
  () => import('../../features/create-room/CreateRoomModal'),
  'CreateRoomModalRenderer'
);
export const CreateSpaceModalRenderer = lazyNamed(
  () => import('../../features/create-space/CreateSpaceModal'),
  'CreateSpaceModalRenderer'
);
export const RoomSettingsRenderer = lazyNamed(
  () => import('../../features/room-settings/RoomSettingsRenderer'),
  'RoomSettingsRenderer'
);
export const SpaceSettingsRenderer = lazyNamed(
  () => import('../../features/space-settings/SpaceSettingsRenderer'),
  'SpaceSettingsRenderer'
);
export const IncomingCallDialog = lazyNamed(
  () => import('../../components/IncomingCallDialog'),
  'IncomingCallDialog'
);

const screens = [
  IncomingCallDialog,
  Home,
  HomeSearch,
  HomeCreateRoom,
  Direct,
  DirectCreate,
  DirectHome,
  Agents,
  Space,
  SpaceSearch,
  Spaces,
  Explore,
  FeaturedRooms,
  PublicRooms,
  Inbox,
  SavedMessages,
  MyTasks,
  Agenda,
  ActivityPane,
  ActivityStart,
  Create,
  WelcomePage,
  SidebarNav,
  Room,
  Lobby,
  SearchModalRenderer,
  UserRoomProfileRenderer,
  CreateRoomModalRenderer,
  CreateSpaceModalRenderer,
  RoomSettingsRenderer,
  SpaceSettingsRenderer,
];

/** Downloads every desktop page; failures are left for the page's own render. */
export const preloadDesktopScreens = (): void => {
  screens.forEach((screen) => {
    screen.preload().catch(() => undefined);
  });
};
