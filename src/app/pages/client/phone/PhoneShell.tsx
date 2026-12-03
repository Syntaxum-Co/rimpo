import React, { MouseEvent, ReactNode, useCallback, useEffect, useMemo, useRef } from 'react';
import { Box, color } from 'folds';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAtomValue } from 'jotai';
import { Icons } from '../../../icons';
import { ThemeKind, useTheme } from '../../../hooks/useTheme';
import { resolveColor } from '../../../utils/resolveColor';
import { setSystemBars } from '../../../plugins/android/ui';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { roomToUnreadAtom } from '../../../state/room/roomToUnread';
import { getAgentsPath, getHomePath, getInboxPath } from '../../pathUtils';
import { BottomNav, BottomNavItem, PhoneScreen } from './chrome';
import { cameFromConversations, PhoneTab, PhoneTabState, phoneLocation, tabSwitch } from './tabs';
import { countUnreadRooms, isRoomUnread } from './data/conversations';
import { useSpaceGraph } from './hooks/useSpaceGraph';
import { useVerifyPrompt } from './hooks/useThisDeviceVerification';

const TABS: Array<BottomNavItem & { key: PhoneTab }> = [
  { key: 'conversations', label: 'Conversations', icon: Icons.MessagesSquare, to: getHomePath() },
  { key: 'agents', label: 'Agents', icon: Icons.Sparkles, to: getAgentsPath() },
  { key: 'activity', label: 'Activity', icon: Icons.Bell, to: getInboxPath() },
];

const isTab = (key: string): key is PhoneTab => TABS.some((tab) => tab.key === key);

/** Rooms with unread messages across every switcher entry (spaces themselves excluded). */
const useUnreadRoomCount = (): number => {
  const graph = useSpaceGraph();
  const rooms = useAtomValue(allRoomsAtom);
  const unread = useAtomValue(roomToUnreadAtom);
  return useMemo(
    () =>
      countUnreadRooms(
        rooms.filter((id) => !graph.isSpace(id)),
        (id) => isRoomUnread(unread, id)
      ),
    [graph, rooms, unread]
  );
};

/**
 * Phone app frame: the current screen, plus the bottom navigation on tab roots. Pushed screens
 * (rooms, search, settings, details) cover the whole height and bring their own back action.
 */
export function PhoneShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useTheme();
  const { pathname } = location;
  const { tab, root } = phoneLocation(pathname);
  const unreadRooms = useUnreadRoomCount();
  useVerifyPrompt();
  const tabs = useMemo(
    () =>
      TABS.map((item) => (item.key === 'conversations' ? { ...item, badge: unreadRooms } : item)),
    [unreadRooms]
  );

  // Tab switches crossfade; the previous path is still in the ref while the new one renders.
  const previousPath = useRef(pathname);
  const fade = root && phoneLocation(previousPath.current).root;
  useEffect(() => {
    previousPath.current = pathname;
  }, [pathname]);

  useEffect(() => {
    document.body.classList.add('phone-ui');
    return () => document.body.classList.remove('phone-ui');
  }, []);

  // Every screen announces its bars: the Android activity sends insets after the first message.
  // Deferred a frame so the theme classes (applied by an ancestor's effect) are in place.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const navColor = resolveColor(root ? color.Background.Container : color.Surface.Container);
      if (navColor) setSystemBars({ navColor, navLightIcons: theme.kind === ThemeKind.Dark });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pathname, root, theme]);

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

  return (
    <Box grow="Yes" direction="Column">
      <PhoneScreen fade={fade}>{children}</PhoneScreen>
      {root && <BottomNav items={tabs} activeKey={tab} onSelect={selectTab} />}
    </Box>
  );
}
