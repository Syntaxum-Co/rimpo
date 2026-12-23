import { matchPath } from 'react-router-dom';
import {
  AGENTS_MANAGE_PATH,
  AGENTS_PATH,
  CREATE_PATH,
  DAY_NOTE_PATH,
  DAY_PATH,
  DIRECT_PATH,
  EXPLORE_PATH,
  HOME_PATH,
  INBOX_PATH,
  SAVED_PATH,
  SETTINGS_PATH,
  SPACE_PATH,
  SPACES_PATH,
  TASKS_PATH,
  AGENDA_PATH,
  VERIFY_DEVICE_PATH,
} from '../../paths';

export type PhoneTab = 'conversations' | 'direct' | 'activity' | 'day';

const TABS: readonly PhoneTab[] = ['conversations', 'direct', 'activity', 'day'];

/** Where a path sits in the phone UI: its tab, and whether it is that tab's root screen. */
export type PhoneLocation = { tab: PhoneTab; root: boolean };

/**
 * Router state of history entries. `phoneTabFromConversations` marks entries pushed by leaving
 * the Conversations root for another tab; `phoneOpenedFrom` is the tab whose header opened a
 * screen that belongs to no tab of its own (Agents).
 */
export type PhoneTabState = { phoneTabFromConversations?: boolean; phoneOpenedFrom?: PhoneTab };

const is = (path: string, pathname: string, end = true): boolean =>
  matchPath({ path, caseSensitive: true, end }, pathname) !== null;

// Top-level pages that `SPACE_PATH` would otherwise take for a space.
const NOT_A_SPACE = [
  SPACES_PATH,
  EXPLORE_PATH,
  CREATE_PATH,
  DAY_PATH,
  SAVED_PATH,
  TASKS_PATH,
  AGENDA_PATH,
  SETTINGS_PATH,
  VERIFY_DEVICE_PATH,
];

/** The tab that opened this entry's screen, from its router state. */
export const openedFrom = (state: unknown): PhoneTab | undefined => {
  if (typeof state !== 'object' || state === null) return undefined;
  const tab = (state as PhoneTabState).phoneOpenedFrom;
  return TABS.find((known) => known === tab);
};

/**
 * State for a screen pushed from an Agents screen, so it keeps the tab that opened Agents.
 */
export const keepOpener = (state: unknown): PhoneTabState | undefined => {
  const tab = openedFrom(state);
  return tab && { phoneOpenedFrom: tab };
};

export const phoneLocation = (pathname: string, state?: unknown): PhoneLocation => {
  // Agents and the Agent Manager are pushed from a tab root's header; a cold link sits under
  // Rooms. (The manager's paths are not a space either.)
  if (is(AGENTS_PATH, pathname, false) || is(AGENTS_MANAGE_PATH, pathname, false)) {
    return { tab: openedFrom(state) ?? 'conversations', root: false };
  }
  if (is(INBOX_PATH, pathname, false)) return { tab: 'activity', root: is(INBOX_PATH, pathname) };
  if (is(DIRECT_PATH, pathname, false)) return { tab: 'direct', root: is(DIRECT_PATH, pathname) };
  // The views of My day are all its root; a page is pushed over them.
  if (is(DAY_PATH, pathname, false)) return { tab: 'day', root: !is(DAY_NOTE_PATH, pathname) };
  // Room lists (home, a space) are the Conversations root; everything else is a pushed screen.
  const root =
    is(HOME_PATH, pathname) ||
    (is(SPACE_PATH, pathname) && !NOT_A_SPACE.some((path) => is(path, pathname)));
  return { tab: 'conversations', root };
};

const TAB_ROOTS: Record<PhoneTab, string> = {
  conversations: HOME_PATH,
  direct: DIRECT_PATH,
  activity: INBOX_PATH,
  day: DAY_PATH,
};

/**
 * What stays on screen while the path changes: the views of My day under one header, and a new
 * page that gets its address once it is saved.
 */
export const screenKey = (pathname: string): string => {
  if (is(DAY_NOTE_PATH, pathname)) return DAY_NOTE_PATH;
  return is(DAY_PATH, pathname, false) ? DAY_PATH : pathname;
};

/**
 * The root of the tab a screen belongs to: where back goes from a cold link with nothing of
 * the app below it.
 */
export const tabRootPath = (pathname: string, state?: unknown): string =>
  TAB_ROOTS[phoneLocation(pathname, state).tab];

export const cameFromConversations = (state: unknown): boolean =>
  typeof state === 'object' &&
  state !== null &&
  (state as PhoneTabState).phoneTabFromConversations === true;

export type TabSwitch = 'none' | 'push' | 'replace' | 'back';

/**
 * How a tab switch moves through history, so back walks: other tab root → Conversations root →
 * out of the app. Conversations pushes the other tabs; the other tabs replace each other; and
 * Conversations is reached by going back when it is the entry below, else by replacing.
 */
export const tabSwitch = (
  from: PhoneTab,
  to: PhoneTab,
  fromConversationsBelow: boolean
): TabSwitch => {
  if (from === to) return 'none';
  if (from === 'conversations') return 'push';
  if (to === 'conversations' && fromConversationsBelow) return 'back';
  return 'replace';
};
