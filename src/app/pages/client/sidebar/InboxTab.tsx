import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAtomValue } from 'jotai';
import { Icons } from '../../../icons';
import { SidebarItem, SidebarItemTooltip, SidebarNavButton } from '../../../components/sidebar';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { roomToUnreadAtom } from '../../../state/room/roomToUnread';
import { IconRing } from '../../../styles/Motion.css';
import { mentionedRooms } from '../../../features/activity/data';
import { dueRemindersAtom } from '../../../features/reminders/reminderAtoms';
import { joinRequestsAtom } from '../../../state/joinRequests';
import { allInvitesAtom } from '../../../state/room-list/inviteList';
import {
  getInboxInvitesPath,
  getInboxNotificationsPath,
  getInboxPath,
  joinPathComponent,
} from '../../pathUtils';
import { useInboxSelected } from '../../../hooks/router/useInbox';
import { ScreenSize, useScreenSizeContext } from '../../../hooks/useScreenSize';
import { useNavToActivePathAtom } from '../../../state/hooks/navToActivePath';

export function InboxTab() {
  const { t } = useTranslation();
  const screenSize = useScreenSizeContext();
  const navigate = useNavigate();
  const navToActivePath = useAtomValue(useNavToActivePathAtom());
  const inboxSelected = useInboxSelected();
  const allInvites = useAtomValue(allInvitesAtom);
  const inviteCount = allInvites.length + useAtomValue(joinRequestsAtom).length;
  // What waits for you: invites, requests to join, due reminders, and the rooms where someone
  // mentioned you.
  const mentions = mentionedRooms(
    useAtomValue(allRoomsAtom),
    useAtomValue(roomToUnreadAtom)
  ).length;
  const needsYou = inviteCount + useAtomValue(dueRemindersAtom).length + mentions;

  const handleInboxClick = () => {
    if (screenSize === ScreenSize.Mobile) {
      navigate(getInboxPath());
      return;
    }
    const activePath = navToActivePath.get('inbox');
    if (activePath) {
      navigate(joinPathComponent(activePath));
      return;
    }

    const path = inviteCount > 0 ? getInboxInvitesPath() : getInboxNotificationsPath();
    navigate(path);
  };

  return (
    <SidebarItem>
      <SidebarItemTooltip tooltip={t('Desktop.nav.inbox')}>
        {(triggerRef) => (
          <SidebarNavButton
            ref={triggerRef}
            icon={Icons.Bell}
            label={t('Desktop.nav.inbox')}
            active={inboxSelected}
            unread={needsYou > 0 ? { total: needsYou, highlight: needsYou } : undefined}
            gesture={IconRing}
            rings
            onClick={handleInboxClick}
          />
        )}
      </SidebarItemTooltip>
    </SidebarItem>
  );
}
