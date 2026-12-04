import { matchPath } from 'react-router-dom';
import {
  AGENTS_MANAGE_PATH,
  AGENTS_PATH,
  CREATE_PATH,
  DIRECT_PATH,
  EXPLORE_PATH,
  HOME_PATH,
  INBOX_PATH,
  SETTINGS_PATH,
  SPACE_PATH,
  SPACES_PATH,
  VERIFY_DEVICE_PATH,
} from '../../paths';

export type PhoneTab = 'conversations' | 'agents' | 'activity';

/** Where a path sits in the phone UI: its tab, and whether it is that tab's root screen. */
export type PhoneLocation = { tab: PhoneTab; root: boolean };

const is = (path: string, pathname: string, end = true): boolean =>
  matchPath({ path, caseSensitive: true, end }, pathname) !== null;

// Top-level pages that `SPACE_PATH` would otherwise take for a space.
const NOT_A_SPACE = [SPACES_PATH, EXPLORE_PATH, CREATE_PATH, SETTINGS_PATH, VERIFY_DEVICE_PATH];

export const phoneLocation = (pathname: string): PhoneLocation => {
  if (is(AGENTS_PATH, pathname, false)) return { tab: 'agents', root: is(AGENTS_PATH, pathname) };
  // The Agent Manager's screens are pushed from the Agents tab (and are not a space).
  if (is(AGENTS_MANAGE_PATH, pathname, false)) return { tab: 'agents', root: false };
  if (is(INBOX_PATH, pathname, false)) return { tab: 'activity', root: is(INBOX_PATH, pathname) };
  // Room lists (home, direct messages, a space) are the Conversations root until the phone
  // conversations screen replaces them; everything else is a pushed screen.
  const root =
    is(HOME_PATH, pathname) ||
    is(DIRECT_PATH, pathname) ||
    (is(SPACE_PATH, pathname) && !NOT_A_SPACE.some((path) => is(path, pathname)));
  return { tab: 'conversations', root };
};

/** Marks history entries pushed by leaving the Conversations root for another tab. */
export type PhoneTabState = { phoneTabFromConversations?: boolean };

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
