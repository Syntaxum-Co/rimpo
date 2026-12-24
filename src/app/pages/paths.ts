export const ROOT_PATH = '/';

export type LoginPathSearchParams = {
  username?: string;
  email?: string;
  loginToken?: string;
};
export const LOGIN_PATH = '/login/:server?/';

export type RegisterPathSearchParams = {
  username?: string;
  email?: string;
  token?: string;
};
export const REGISTER_PATH = '/register/:server?/';

export type ResetPasswordPathSearchParams = {
  email?: string;
};
export const RESET_PASSWORD_PATH = '/reset-password/:server?/';

export const _CREATE_PATH = 'create/';
export const _JOIN_PATH = 'join/';
export const _LOBBY_PATH = 'lobby/';
/**
 * array of rooms and senders mxId assigned
 * to search param as string should be "," separated
 * Like: url?rooms=!one:server,!two:server
 */
export type _SearchPathSearchParams = {
  global?: string;
  term?: string;
  order?: string;
  rooms?: string;
  senders?: string;
};
export const _SEARCH_PATH = 'search/';

export type _RoomSearchParams = {
  /* comma separated string of servers */
  viaServers?: string;
};
export const _ROOM_PATH = ':roomIdOrAlias/:eventId?/';
/** Phones: Room info, a pushed screen over the room. Event IDs start with `$`, never `info`. */
export const _ROOM_INFO_PATH = ':roomIdOrAlias/info/';
/** Phones: a thread, a pushed screen over the room. `thread` is never an event ID either. */
export const _ROOM_THREAD_PATH = ':roomIdOrAlias/thread/:threadRootId/';
/** Phones: Room settings, pushed from Room info. `settings` is not an event ID either. */
export const _ROOM_SETTINGS_PATH = ':roomIdOrAlias/settings/';
/** Phones: roles and permissions, pushed from Room settings or from a space's lobby. */
export const _ROOM_ROLES_PATH = ':roomIdOrAlias/settings/roles/';
export const _SPACE_ROLES_PATH = `${_LOBBY_PATH}roles/`;

export const HOME_PATH = '/home/';
export const HOME_CREATE_PATH = `/home/${_CREATE_PATH}`;
export const HOME_JOIN_PATH = `/home/${_JOIN_PATH}`;
export const HOME_SEARCH_PATH = `/home/${_SEARCH_PATH}`;
export const HOME_ROOM_PATH = `/home/${_ROOM_PATH}`;

export const DIRECT_PATH = '/direct/';
export type DirectCreateSearchParams = {
  userId?: string;
};
export const DIRECT_CREATE_PATH = `/direct/${_CREATE_PATH}`;
export const DIRECT_ROOM_PATH = `/direct/${_ROOM_PATH}`;

export const SPACES_PATH = '/spaces/';
export const SPACE_PATH = '/:spaceIdOrAlias/';
export const SPACE_LOBBY_PATH = `/:spaceIdOrAlias/${_LOBBY_PATH}`;
export const SPACE_SEARCH_PATH = `/:spaceIdOrAlias/${_SEARCH_PATH}`;
export const SPACE_ROOM_PATH = `/:spaceIdOrAlias/${_ROOM_PATH}`;

export const _FEATURED_PATH = 'featured/';
export const _SERVER_PATH = ':server/';
export const EXPLORE_PATH = '/explore/';
export const EXPLORE_FEATURED_PATH = `/explore/${_FEATURED_PATH}`;

export type ExploreServerPathSearchParams = {
  limit?: string;
  since?: string;
  term?: string;
  type?: string;
  instance?: string;
};
export const EXPLORE_SERVER_PATH = `/explore/${_SERVER_PATH}`;

export const CREATE_PATH = '/create';

export const _NOTIFICATIONS_PATH = 'notifications/';
export const _INVITES_PATH = 'invites/';
export const INBOX_PATH = '/inbox/';
export type InboxNotificationsPathSearchParams = {
  only?: string;
};
export const INBOX_NOTIFICATIONS_PATH = `/inbox/${_NOTIFICATIONS_PATH}`;
export const INBOX_INVITES_PATH = `/inbox/${_INVITES_PATH}`;

/** My day: what the person has for today, and each kind of it on its own. */
export const DAY_PATH = '/day/';
export const DAY_TASKS_PATH = '/day/tasks/';
export type DayAgendaPathSearchParams = {
  /** The day to show, `2026-12-24`. */
  on?: string;
  /** The hours of that day, opened from another view; the view chosen before stays. */
  view?: 'day';
};
export const DAY_AGENDA_PATH = '/day/agenda/';
export const DAY_NOTES_PATH = '/day/notes/';
/** `new`, or the event ID of the page. */
export const DAY_NOTE_PATH = '/day/notes/:noteId/';
export const DAY_SAVED_PATH = '/day/saved/';

/** Where saved messages, tasks and the calendar were before My day. They lead to it. */
export const SAVED_PATH = '/saved/';
export const TASKS_PATH = '/tasks/';
export const AGENDA_PATH = '/agenda/';

/** The agents you can call, on the phone and on desktop. */
export const AGENTS_PATH = '/agents/';
/**
 * Phone only: the Agent Manager's list, then a new agent and an agent's settings. Outside
 * `/agents/` so no agent ID can collide with it; the Gateway also reserves `manage` and `new`.
 */
export const AGENTS_MANAGE_PATH = '/agents-manage/';
export const AGENTS_MANAGE_NEW_PATH = '/agents-manage/new/';
export const AGENTS_MANAGE_AGENT_PATH = '/agents-manage/:agentId/';
/** Phone only: one agent's detail. */
export const AGENT_PATH = '/agents/:agentId/';

/** Phone only: profile and settings, then one of its sections (account, devices…). */
export const SETTINGS_PATH = '/settings/';
export const SETTINGS_SECTION_PATH = '/settings/:section/';

/** Phone only: "Protect this device" (verify this session). */
export const VERIFY_DEVICE_PATH = '/verify/';

export const SPACE_SETTINGS_PATH = '/space-settings/';

export const ROOM_SETTINGS_PATH = '/room-settings/';
