import React, { useCallback, useEffect } from 'react';
import { useAtom } from 'jotai';
import { INotification } from 'matrix-js-sdk';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import {
  ActivityFilter,
  ActivityList,
  MentionKind,
  useActivity,
} from '../../../../features/activity';
import { getHomeSearchPath, getInboxPath } from '../../../pathUtils';
import type { InviteData } from '../../inbox/inviteData';
import { LargeHeader } from '../chrome';
import { NAV_DOCK_SPACE } from '../chrome/chrome.css';
import { activityFilterAtom } from '../state';
import { roomThreadPath } from '../data/roomInfo';
import { TabHeaderActions } from '../conversations/TabHeaderMarks';
import { useConnectionLabel } from '../hooks/useConnectionStatus';
import * as listCss from '../conversations/conversations.css';

/**
 * The Activity tab: the shared list, across every space like the tab's coral dot. A row opens
 * its message in the room. No FAB: the tab has no main action of its own.
 */
export function Activity() {
  const { t } = useTranslation();
  const connection = useConnectionLabel();
  const navigate = useNavigate();
  const { navigateRoom, navigateSpace, getRoomNavigatePath } = useRoomNavigate();
  const [filter, setFilter] = useAtom(activityFilterAtom);
  const activity = useActivity(filter);

  const open = useCallback(
    (notification: INotification, kind: MentionKind) => {
      const roomId = notification.room_id;
      if (kind.kind === 'thread' && kind.threadRootId !== notification.event.event_id) {
        navigate(roomThreadPath(getRoomNavigatePath(roomId), undefined, kind.threadRootId));
      } else {
        navigateRoom(roomId, notification.event.event_id);
      }
    },
    [navigate, navigateRoom, getRoomNavigatePath]
  );

  const openJoined = (invite: InviteData) => {
    if (invite.isSpace) navigateSpace(invite.roomId);
    else navigateRoom(invite.roomId);
  };

  return (
    <div className={listCss.screen} style={{ ['--activity-end' as string]: NAV_DOCK_SPACE }}>
      <LargeHeader
        title={t('Phone.activity.title')}
        subtitle={t('Phone.activity.everywhere')}
        status={connection}
        trailing={<TabHeaderActions />}
        search={{
          placeholder: t('Phone.conversations.search'),
          onOpen: () => navigate(getHomeSearchPath()),
        }}
      />
      <ActivityList
        touch
        activity={activity}
        filter={filter}
        onFilter={setFilter}
        onOpen={open}
        onOpenJoined={openJoined}
      />
    </div>
  );
}

/**
 * Cinny's `/inbox/notifications/` and `/inbox/invites/` (notification taps, old links) on the
 * phone: the Activity tab on the matching chip.
 */
export function ActivityRedirect({ filter }: { filter: ActivityFilter }) {
  const navigate = useNavigate();
  const [, setFilter] = useAtom(activityFilterAtom);
  useEffect(() => {
    setFilter(filter);
    navigate(getInboxPath(), { replace: true });
  }, [filter, setFilter, navigate]);
  return null;
}
