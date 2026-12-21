import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAtomValue } from 'jotai';
import { Icons } from '../../../icons';
import { SidebarItem, SidebarItemTooltip, SidebarNavButton } from '../../../components/sidebar';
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
  const inviteCount = allInvites.length;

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
            unread={inviteCount > 0 ? { total: inviteCount, highlight: inviteCount } : undefined}
            onClick={handleInboxClick}
          />
        )}
      </SidebarItemTooltip>
    </SidebarItem>
  );
}
