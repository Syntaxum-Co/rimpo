import { generatePath, Path } from 'react-router-dom';
import {
  DIRECT_CREATE_PATH,
  DIRECT_PATH,
  DIRECT_ROOM_PATH,
  EXPLORE_FEATURED_PATH,
  EXPLORE_PATH,
  EXPLORE_SERVER_PATH,
  HOME_CREATE_PATH,
  HOME_JOIN_PATH,
  HOME_PATH,
  HOME_ROOM_PATH,
  HOME_SEARCH_PATH,
  LOGIN_PATH,
  INBOX_INVITES_PATH,
  INBOX_NOTIFICATIONS_PATH,
  INBOX_PATH,
  REGISTER_PATH,
  RESET_PASSWORD_PATH,
  ROOT_PATH,
  SPACE_LOBBY_PATH,
  SPACE_PATH,
  SPACES_PATH,
  SPACE_ROOM_PATH,
  SPACE_SEARCH_PATH,
  CREATE_PATH,
  AGENTS_PATH,
  AGENTS_MANAGE_PATH,
  AGENTS_MANAGE_NEW_PATH,
  DAY_AGENDA_PATH,
  DAY_NOTES_PATH,
  DAY_PATH,
  DAY_SAVED_PATH,
  DAY_TASKS_PATH,
  DayAgendaPathSearchParams,
  SETTINGS_PATH,
  VERIFY_DEVICE_PATH,
  _ROOM_PATH,
} from './paths';
import { trimLeadingSlash, trimTrailingSlash } from '../utils/common';
import { HashRouterConfig } from '../hooks/useClientConfig';

export const joinPathComponent = (path: Path): string => path.pathname + path.search + path.hash;

export const withSearchParam = <T extends Record<string, string>>(
  path: string,
  searchParam: T
): string => {
  const params = new URLSearchParams(searchParam);

  return `${path}?${params}`;
};
export const encodeSearchParamValueArray = (ids: string[]): string => ids.join(',');
export const decodeSearchParamValueArray = (idsParam: string): string[] => idsParam.split(',');

export const getOriginBaseUrl = (hashRouterConfig?: HashRouterConfig): string => {
  const baseUrl = `${trimTrailingSlash(window.location.origin)}${import.meta.env.BASE_URL}`;

  if (hashRouterConfig?.enabled) {
    return `${trimTrailingSlash(baseUrl)}/#${hashRouterConfig.basename}`;
  }

  return baseUrl;
};

export const withOriginBaseUrl = (baseUrl: string, path: string): string =>
  `${trimTrailingSlash(baseUrl)}${path}`;

export const getAppPathFromHref = (baseUrl: string, href: string): string => {
  // if hash is in baseUrl means we are using hashRouter
  const baseHashIndex = baseUrl.indexOf('#');
  if (baseHashIndex > -1) {
    const hrefHashIndex = href.indexOf('#');
    // href may/not have "/" around "#"
    // we need to take care of this when extracting app path
    const trimmedBaseUrl = trimLeadingSlash(baseUrl.slice(baseHashIndex + 1));
    const trimmedHref = trimLeadingSlash(href.slice(hrefHashIndex + 1));

    const appPath = trimmedHref.slice(trimmedBaseUrl.length);
    return `/${trimLeadingSlash(appPath)}`;
  }

  return href.slice(trimTrailingSlash(baseUrl).length);
};

export const getRootPath = (): string => ROOT_PATH;

export const getLoginPath = (server?: string): string => {
  const params = server ? { server: encodeURIComponent(server) } : undefined;
  return generatePath(LOGIN_PATH, params);
};

export const getRegisterPath = (server?: string): string => {
  const params = server ? { server: encodeURIComponent(server) } : undefined;
  return generatePath(REGISTER_PATH, params);
};

export const getResetPasswordPath = (server?: string): string => {
  const params = server ? { server: encodeURIComponent(server) } : undefined;
  return generatePath(RESET_PASSWORD_PATH, params);
};

export const getHomePath = (): string => HOME_PATH;
export const getHomeCreatePath = (): string => HOME_CREATE_PATH;
export const getHomeJoinPath = (): string => HOME_JOIN_PATH;
export const getHomeSearchPath = (): string => HOME_SEARCH_PATH;
export const getHomeRoomPath = (roomIdOrAlias: string, eventId?: string): string => {
  const params = {
    roomIdOrAlias: encodeURIComponent(roomIdOrAlias),
    eventId: eventId ? encodeURIComponent(eventId) : null,
  };

  return generatePath(HOME_ROOM_PATH, params);
};

export const getDirectPath = (): string => DIRECT_PATH;
export const getDirectCreatePath = (): string => DIRECT_CREATE_PATH;
export const getDirectRoomPath = (roomIdOrAlias: string, eventId?: string): string => {
  const params = {
    roomIdOrAlias: encodeURIComponent(roomIdOrAlias),
    eventId: eventId ? encodeURIComponent(eventId) : null,
  };

  return generatePath(DIRECT_ROOM_PATH, params);
};

export const getSpacesPath = (): string => SPACES_PATH;

export const getSpacePath = (spaceIdOrAlias: string): string => {
  const params = {
    spaceIdOrAlias: encodeURIComponent(spaceIdOrAlias),
  };

  return generatePath(SPACE_PATH, params);
};
export const getSpaceLobbyPath = (spaceIdOrAlias: string): string => {
  const params = {
    spaceIdOrAlias: encodeURIComponent(spaceIdOrAlias),
  };
  return generatePath(SPACE_LOBBY_PATH, params);
};
export const getSpaceSearchPath = (spaceIdOrAlias: string): string => {
  const params = {
    spaceIdOrAlias: encodeURIComponent(spaceIdOrAlias),
  };
  return generatePath(SPACE_SEARCH_PATH, params);
};
export const getSpaceRoomPath = (
  spaceIdOrAlias: string,
  roomIdOrAlias: string,
  eventId?: string
): string => {
  const params = {
    spaceIdOrAlias: encodeURIComponent(spaceIdOrAlias),
    roomIdOrAlias: encodeURIComponent(roomIdOrAlias),
    eventId: eventId ? encodeURIComponent(eventId) : null,
  };

  return generatePath(SPACE_ROOM_PATH, params);
};

export const getExplorePath = (): string => EXPLORE_PATH;
export const getExploreFeaturedPath = (): string => EXPLORE_FEATURED_PATH;
export const getExploreServerPath = (server: string): string => {
  const params = {
    server: encodeURIComponent(server),
  };
  return generatePath(EXPLORE_SERVER_PATH, params);
};

export const getCreatePath = (): string => CREATE_PATH;

export const getInboxPath = (): string => INBOX_PATH;
export const getInboxNotificationsPath = (): string => INBOX_NOTIFICATIONS_PATH;
export const getInboxInvitesPath = (): string => INBOX_INVITES_PATH;

export const getDayPath = (): string => DAY_PATH;
export const getDayTasksPath = (): string => DAY_TASKS_PATH;
export const getDayAgendaPath = (on?: string, view?: 'day'): string =>
  on
    ? withSearchParam<DayAgendaPathSearchParams>(DAY_AGENDA_PATH, { on, ...(view && { view }) })
    : DAY_AGENDA_PATH;
export const getDayNotesPath = (): string => DAY_NOTES_PATH;
export const getDayNotePath = (noteId: string): string =>
  `${DAY_NOTES_PATH}${encodeURIComponent(noteId)}/`;
export const getDaySavedPath = (): string => DAY_SAVED_PATH;
/** Desktop Activity with one of its filters, and nothing open. */
export const getInboxFilterPath = (filter: 'all' | 'mentions' | 'invites'): string => {
  if (filter === 'invites') return INBOX_INVITES_PATH;
  return filter === 'mentions'
    ? withSearchParam(INBOX_NOTIFICATIONS_PATH, { only: 'highlight' })
    : INBOX_NOTIFICATIONS_PATH;
};

/** Desktop Activity with a room, a message or a thread open beside the list. */
export const getInboxItemPath = (
  filter: 'all' | 'mentions' | 'invites',
  roomIdOrAlias: string,
  eventId?: string,
  threadRootId?: string
): string => {
  const base = filter === 'invites' ? INBOX_INVITES_PATH : INBOX_NOTIFICATIONS_PATH;
  const search = new URLSearchParams();
  if (filter === 'mentions') search.set('only', 'highlight');
  if (threadRootId) search.set('thread', threadRootId);
  const path = generatePath(`${base}${_ROOM_PATH}`, {
    roomIdOrAlias: encodeURIComponent(roomIdOrAlias),
    eventId: eventId ? encodeURIComponent(eventId) : null,
  });
  return search.size > 0 ? `${path}?${search}` : path;
};

export const getAgentsPath = (): string => AGENTS_PATH;
export const getAgentsManagePath = (): string => AGENTS_MANAGE_PATH;
export const getAgentsManageNewPath = (): string => AGENTS_MANAGE_NEW_PATH;
export const getAgentsManageAgentPath = (agentId: string): string =>
  `${AGENTS_MANAGE_PATH}${encodeURIComponent(agentId)}/`;
// Built by hand: `generatePath` drops the trailing slash every other phone path keeps.
export const getAgentPath = (agentId: string): string =>
  `${AGENTS_PATH}${encodeURIComponent(agentId)}/`;
export const getSettingsPath = (): string => SETTINGS_PATH;
export const getSettingsSectionPath = (section: string): string =>
  `${SETTINGS_PATH}${encodeURIComponent(section)}/`;
export const getVerifyDevicePath = (): string => VERIFY_DEVICE_PATH;
