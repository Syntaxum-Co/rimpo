import { lazyNamed } from '../../../utils/lazyNamed';

// Phone screens other than Rooms load on demand, so the first paint of /home/ only parses the
// shell and the chat list. PhoneShell preloads them once the list is on screen.
export const PhoneRoom = lazyNamed(() => import('./room/PhoneRoom'), 'PhoneRoom');
export const PhoneThread = lazyNamed(() => import('./room/PhoneThread'), 'PhoneThread');
export const RoomInfo = lazyNamed(() => import('./room/RoomInfo'), 'RoomInfo');
export const RoomSettings = lazyNamed(() => import('./room/RoomSettings'), 'RoomSettings');
export const RoomRoles = lazyNamed(() => import('./roles/RolesPermissions'), 'RoomRoles');
export const SpaceRoles = lazyNamed(() => import('./roles/RolesPermissions'), 'SpaceRoles');
export const SavedScreen = lazyNamed(() => import('./room/SavedScreen'), 'SavedScreen');
export const TasksScreen = lazyNamed(() => import('./tasks/TasksScreen'), 'TasksScreen');
export const AgendaScreen = lazyNamed(() => import('./agenda/AgendaScreen'), 'AgendaScreen');
export const PhoneSearch = lazyNamed(() => import('./search/PhoneSearch'), 'PhoneSearch');
export const PhoneSettings = lazyNamed(() => import('./settings/PhoneSettings'), 'PhoneSettings');
export const ProtectDevice = lazyNamed(() => import('./verify/ProtectDevice'), 'ProtectDevice');
export const NewMessage = lazyNamed(() => import('./create/NewMessage'), 'NewMessage');
export const CreateRoom = lazyNamed(() => import('./create/CreateRoom'), 'CreateRoom');
export const JoinCreateSpace = lazyNamed(
  () => import('./spaces/JoinCreateSpace'),
  'JoinCreateSpace'
);
export const SpaceLobby = lazyNamed(() => import('./spaces/SpaceLobby'), 'SpaceLobby');
export const PhoneExplore = lazyNamed(() => import('./explore/PhoneExplore'), 'PhoneExplore');
export const AgentsScreen = lazyNamed(() => import('./agents/AgentsScreen'), 'AgentsScreen');
export const AgentDetail = lazyNamed(() => import('./agents/AgentDetail'), 'AgentDetail');
export const ManageAgents = lazyNamed(() => import('./agents/manage/ManageAgents'), 'ManageAgents');
export const AgentEditor = lazyNamed(() => import('./agents/manage/AgentEditor'), 'AgentEditor');
// Calls load once there is one (or one rings).
export const PhoneCallScreen = lazyNamed(() => import('./call/PhoneCallScreen'), 'PhoneCallScreen');
export const CallBar = lazyNamed(() => import('./call/PhoneCallScreen'), 'CallBar');
export const PhoneIncomingCall = lazyNamed(
  () => import('./call/PhoneIncomingCall'),
  'PhoneIncomingCall'
);
export const Activity = lazyNamed(() => import('./activity/Activity'), 'Activity');
export const ActivityRedirect = lazyNamed(() => import('./activity/Activity'), 'ActivityRedirect');

const screens = [
  PhoneRoom,
  PhoneThread,
  RoomInfo,
  RoomSettings,
  RoomRoles,
  SavedScreen,
  TasksScreen,
  AgendaScreen,
  PhoneSearch,
  PhoneSettings,
  ProtectDevice,
  NewMessage,
  CreateRoom,
  JoinCreateSpace,
  SpaceLobby,
  PhoneExplore,
  AgentsScreen,
  AgentDetail,
  ManageAgents,
  AgentEditor,
  Activity,
  PhoneCallScreen,
  PhoneIncomingCall,
];

/** Downloads every lazy phone screen; failures are left for the screen's own render. */
export const preloadPhoneScreens = (): void => {
  screens.forEach((screen) => {
    screen.preload().catch(() => undefined);
  });
};
