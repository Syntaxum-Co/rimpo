import React, {
  MouseEvent,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Box, color } from 'folds';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useCallEmbed, useCallJoined } from '../../../hooks/useCallEmbed';
import { Icons } from '../../../icons';
import { ThemeKind, useTheme } from '../../../hooks/useTheme';
import { resolveColor } from '../../../utils/resolveColor';
import { setSystemBars } from '../../../plugins/android/ui';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { mDirectAtom } from '../../../state/mDirectList';
import { joinRequestsAtom } from '../../../state/joinRequests';
import { allInvitesAtom } from '../../../state/room-list/inviteList';
import { roomToUnreadAtom } from '../../../state/room/roomToUnread';
import { getDayPath, getDirectPath, getHomePath, getInboxPath } from '../../pathUtils';
import { BottomNav, BottomNavItem, Fab, PhoneScreen } from './chrome';
import { navDock, phoneHeaderTop } from './chrome/chrome.css';
import {
  cameFromConversations,
  PhoneTab,
  PhoneTabState,
  phoneLocation,
  screenKey,
  tabSwitch,
} from './tabs';
import { tabBadges } from './data/conversations';
import { dueRemindersAtom } from '../../../features/reminders/reminderAtoms';
import { hasNewActivity } from '../../../features/activity/data';
import { useSpaceEntries, useSpaceGraph } from './hooks/useSpaceGraph';
import { useRoomListReady } from './hooks/useRoomListReady';
import { usePhoneEntry } from './state';
import { useVerifyPrompt } from './hooks/useThisDeviceVerification';
import { JoinPreviewSlot } from '../../../features/join-before-navigate';
import { ShellFab, ShellFabProvider } from './shellFab';
import { JoinPreview } from './create/JoinPreview';
import { CallBar, PhoneCallScreen, preloadPhoneScreens } from './lazyScreens';
import { phoneCallOpenAtom, phoneRingingAtom } from './call/useRoomCall';
import { dropHoverStylesOnTouch } from '../../../utils/touchHover';
import { lockPageZoom } from '../../../utils/pageZoom';

// Labels are translation keys.
const TABS: Array<BottomNavItem & { key: PhoneTab }> = [
  {
    key: 'conversations',
    label: 'Phone.tabs.chats',
    icon: Icons.MessageCircle,
    gesture: 'pop',
    to: getHomePath(),
  },
  {
    key: 'direct',
    label: 'Phone.tabs.direct',
    icon: Icons.User,
    gesture: 'lift',
    to: getDirectPath(),
  },
  {
    key: 'activity',
    label: 'Phone.tabs.activity',
    icon: Icons.Bell,
    gesture: 'ring',
    to: getInboxPath(),
  },
  {
    key: 'day',
    label: 'Phone.tabs.day',
    icon: Icons.Day,
    gesture: 'lift',
    to: getDayPath(),
  },
];

const isTab = (key: string): key is PhoneTab => TABS.some((tab) => tab.key === key);

/**
 * The bottom bar's counts. Rooms counts the unread rooms its list shows for the selected entry
 * and Direct its unread direct messages, so each count agrees with its list. Activity gets a
 * dot for new activity: an unread mention, a pending invite or a due reminder, across every entry as the
 * Activity screen lists them.
 */
const useUnreadSummary = (): {
  chats: number;
  direct: number;
  activity: boolean;
  waiting: number;
  /** The tabs where something unread mentions you. */
  mentions: Partial<Record<PhoneTab, boolean>>;
} => {
  const graph = useSpaceGraph();
  const [entry] = usePhoneEntry();
  const { roomsFor } = useSpaceEntries();
  const rooms = useAtomValue(allRoomsAtom);
  const directs = useAtomValue(mDirectAtom);
  const asking =
    useAtomValue(allInvitesAtom).length +
    useAtomValue(joinRequestsAtom).length +
    useAtomValue(dueRemindersAtom).length;
  const unread = useAtomValue(roomToUnreadAtom);
  const ready = useRoomListReady();
  return useMemo(() => {
    const ids = rooms.filter((id) => !graph.isSpace(id));
    const mentioned = (roomIds: Iterable<string>) =>
      [...roomIds].some((id) => (unread.get(id)?.highlight ?? 0) > 0);
    return {
      mentions: {
        conversations: mentioned(roomsFor(entry)),
        direct: mentioned(rooms.filter((id) => directs.has(id))),
      },
      ...tabBadges({
        entryRooms: roomsFor(entry),
        directRooms: rooms.filter((id) => directs.has(id)),
        unread,
        ready,
      }),
      activity: hasNewActivity(ids, asking, unread),
      waiting: ids.reduce((sum, id) => sum + (unread.get(id)?.highlight ?? 0), asking),
    };
  }, [graph, entry, roomsFor, rooms, directs, asking, unread, ready]);
};

/**
 * Phone app frame: the current screen, plus the floating bottom bar and FAB on tab roots.
 * Pushed screens (rooms, search, settings, details) cover the whole height.
 */
export function PhoneShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useTheme();
  const { pathname } = location;
  const { t } = useTranslation();
  const { tab, root } = phoneLocation(pathname, location.state);
  const { chats, direct, activity, waiting, mentions } = useUnreadSummary();
  const [fab, setFab] = useState<ShellFab>();
  const callEmbed = useCallEmbed();
  const callJoined = useCallJoined(callEmbed);
  const callOpen = useAtomValue(phoneCallOpenAtom);
  const ringing = useAtomValue(phoneRingingAtom);
  // A minimized call sits in a bar above the screen, which then starts below it.
  const callBar = !!callEmbed && !callOpen;
  useVerifyPrompt();
  const tabs = useMemo(() => {
    const badges: Partial<Record<PhoneTab, number>> = { conversations: chats, direct };
    return TABS.map((item) => ({
      ...item,
      label: t(item.label),
      badge: badges[item.key],
      mention: mentions[item.key],
      dot: item.key === 'activity' && activity,
      waiting: item.key === 'activity' ? waiting : undefined,
    }));
  }, [t, chats, direct, activity, waiting, mentions]);

  // Tab switches crossfade; the previous path is still in the ref while the new one renders.
  const previousPath = useRef(pathname);
  const fade = root && phoneLocation(previousPath.current).root;
  useEffect(() => {
    previousPath.current = pathname;
  }, [pathname]);

  useEffect(() => {
    document.body.classList.add('phone-ui');
    dropHoverStylesOnTouch();
    const unlockZoom = lockPageZoom();
    return () => {
      document.body.classList.remove('phone-ui');
      unlockZoom();
    };
  }, []);

  // Other screens are split out of the first load; fetch them once the list has had its turn.
  useEffect(() => {
    if (typeof window.requestIdleCallback === 'function') {
      const idle = window.requestIdleCallback(preloadPhoneScreens, { timeout: 3000 });
      return () => window.cancelIdleCallback(idle);
    }
    const timer = window.setTimeout(preloadPhoneScreens, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  // Every screen announces its bars: the Android activity sends insets after the first message.
  // Deferred a frame so the theme classes (applied by an ancestor's effect) are in place.
  useEffect(() => {
    // The call screen and a ringing call paint the bars their own color while they are up.
    const covered = (callOpen && !!callEmbed) || ringing;
    if (covered) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const navColor = resolveColor(root ? color.Background.Container : color.Surface.Container);
      if (!navColor) return;
      const dark = theme.kind === ThemeKind.Dark;
      // The minimized call's bar runs up under the status bar: deep green with light icons in
      // the light theme, mint with dark ones in the dark theme.
      const barColor = callBar ? resolveColor(color.Primary.Main) : undefined;
      const phoneTop = root ? phoneHeaderTop : color.Surface.Container;
      setSystemBars({
        navColor,
        navLightIcons: dark,
        statusColor: barColor ?? resolveColor(phoneTop) ?? navColor,
        statusLightIcons: barColor ? !dark : dark,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pathname, root, theme, callOpen, callEmbed, callBar, ringing]);

  const fromConversationsBelow = cameFromConversations(location.state);
  const selectTab = useCallback(
    (key: string, event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      if (!isTab(key)) return;
      const to = TABS.find((item) => item.key === key)?.to ?? getHomePath();
      const move = tabSwitch(tab, key, fromConversationsBelow);
      if (move === 'back') navigate(-1);
      if (move === 'push') {
        const state: PhoneTabState = { phoneTabFromConversations: true };
        navigate(to, { state });
      }
      if (move === 'replace') {
        const state: PhoneTabState = { phoneTabFromConversations: fromConversationsBelow };
        navigate(to, { replace: true, state });
      }
    },
    [navigate, tab, fromConversationsBelow]
  );

  // The bar floats over the tab roots with the screen's FAB beside it; pushed screens cover
  // the whole height and bring their own back action.
  const dock = root && (
    <div className={navDock} data-chrome>
      <BottomNav items={tabs} activeKey={tab} onSelect={selectTab} />
      {fab && <Fab icon={fab.icon} label={fab.label} onClick={fab.onClick} />}
    </div>
  );

  return (
    <ShellFabProvider value={setFab}>
      <JoinPreviewSlot.Provider value={JoinPreview}>
        <Box grow="Yes" direction="Column">
          {callBar && callEmbed && <CallBar embed={callEmbed} joined={callJoined} />}
          <Box
            grow="Yes"
            direction="Column"
            style={callBar ? { ['--phone-top' as string]: '0px' } : undefined}
          >
            <PhoneScreen screen={screenKey(pathname)} fade={fade} root={root} overlay={dock}>
              {children}
            </PhoneScreen>
          </Box>
        </Box>
        {callEmbed && <PhoneCallScreen embed={callEmbed} joined={callJoined} />}
      </JoinPreviewSlot.Provider>
    </ShellFabProvider>
  );
}
