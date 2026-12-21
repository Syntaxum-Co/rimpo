import React, { useCallback } from 'react';
import { INotification } from 'matrix-js-sdk';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useRoomNavigate } from '../../../hooks/useRoomNavigate';
import { useInboxInvitesSelected } from '../../../hooks/router/useInbox';
import { useSelectedRoom } from '../../../hooks/router/useSelectedRoom';
import { useNavToActivePathMapper } from '../../../hooks/useNavToActivePathMapper';
import { getCanonicalAliasOrRoomId } from '../../../utils/matrix';
import { ActivityFilter, ActivityList, MentionKind, useActivity } from '../../../features/activity';
import * as css from '../../../features/activity/activity.css';
import { getInboxFilterPath, getInboxItemPath } from '../../pathUtils';
import type { InviteData } from './inviteData';

const useFilter = (): ActivityFilter => {
  const invites = useInboxInvitesSelected();
  const [searchParams] = useSearchParams();
  if (invites) return 'invites';
  return searchParams.get('only') === 'highlight' ? 'mentions' : 'all';
};

/**
 * Activity on desktop: the list, which stays while its items are read and answered beside it
 * (`ActivityPane`). The filter and the open item are in the URL, so Back and a reload keep them.
 */
export function Inbox() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const { navigateSpace } = useRoomNavigate();
  useNavToActivePathMapper('inbox');
  const filter = useFilter();
  const { eventId } = useParams();
  const roomId = useSelectedRoom();
  const selected = eventId ?? roomId;
  const activity = useActivity(filter, selected);

  // Moving between items replaces the entry, so Back leaves Activity instead of walking them.
  const replace = !!selected;
  const open = useCallback(
    (notification: INotification, kind: MentionKind) => {
      const room = getCanonicalAliasOrRoomId(mx, notification.room_id);
      const thread = kind.kind === 'thread' ? kind.threadRootId : undefined;
      navigate(getInboxItemPath(filter, room, notification.event.event_id, thread), { replace });
    },
    [mx, navigate, filter, replace]
  );

  const openJoined = (invite: InviteData) => {
    if (invite.isSpace) navigateSpace(invite.roomId);
    else navigate(getInboxItemPath(filter, invite.roomId), { replace });
  };

  return (
    <section className={css.panel} aria-label={t('Phone.activity.title')} data-desktop-activity>
      <header className={css.panelHeader}>
        <h1 className={css.panelTitle}>{t('Phone.activity.title')}</h1>
      </header>
      <ActivityList
        activity={activity}
        filter={filter}
        onFilter={(next) => navigate(getInboxFilterPath(next))}
        selected={selected}
        onOpen={open}
        onSelectInvite={(id) => navigate(getInboxItemPath(filter, id), { replace })}
        onOpenJoined={openJoined}
      />
    </section>
  );
}
