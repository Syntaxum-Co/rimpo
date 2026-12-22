import React, { useId } from 'react';
import classNames from 'classnames';
import { useAtomValue } from 'jotai';
import { Avatar, Icon, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Room } from 'matrix-js-sdk';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { RoomAvatar, RoomIcon } from '../../../components/room-avatar';
import { UnreadBadge, useUnreadLabel } from '../../../components/unread-badge';
import { mDirectAtom } from '../../../state/mDirectList';
import { allInvitesAtom } from '../../../state/room-list/inviteList';
import { roomToParentsAtom } from '../../../state/room/roomToParents';
import { roomToUnreadAtom } from '../../../state/room/roomToUnread';
import { nameInitials } from '../../../utils/common';
import { getCanonicalAliasOrRoomId } from '../../../utils/matrix';
import { getDirectRoomAvatarUrl, getOrphanParents, getRoomAvatarUrl } from '../../../utils/room';
import { factoryRoomIdByActivity } from '../../../utils/sort';
import {
  getDirectRoomPath,
  getHomeRoomPath,
  getInboxInvitesPath,
  getInboxNotificationsPath,
} from '../../pathUtils';
import { useDirectRooms } from '../direct/useDirectRooms';
import { useHomeRooms } from '../home/useHomeRooms';
import { formatConversationTime, isRoomMentioned } from '../phone/data/conversations';
import { useMinuteNow } from '../phone/hooks/useMinuteNow';
import { roomPreview, useRoomListRevision } from '../phone/hooks/usePreview';
import { usePreviewLabels } from '../phone/hooks/usePreviewLabels';
import { startRooms } from './startRooms';
import * as css from './WelcomePage.css';

function StartRow({ room, now }: { room: Room; now: number }) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const unreadLabel = useUnreadLabel();
  const labels = usePreviewLabels();
  const direct = useAtomValue(mDirectAtom).has(room.roomId);
  const roomToParents = useAtomValue(roomToParentsAtom);
  const unread = useAtomValue(roomToUnreadAtom).get(room.roomId);

  const roomIdOrAlias = getCanonicalAliasOrRoomId(mx, room.roomId);
  const [parent] = direct ? [] : getOrphanParents(roomToParents, room.roomId);
  const spaceName = parent && mx.getRoom(parent)?.name;
  const { sender, text, timestamp } = roomPreview(room, mx.getSafeUserId(), direct, labels);

  return (
    <li>
      <Link
        className={css.StartRow}
        data-unread={!!unread}
        to={direct ? getDirectRoomPath(roomIdOrAlias) : getHomeRoomPath(roomIdOrAlias)}
      >
        <Avatar size="300" radii={direct ? 'Pill' : '400'}>
          <RoomAvatar
            roomId={room.roomId}
            src={
              direct
                ? getDirectRoomAvatarUrl(mx, room, 96, authenticated)
                : getRoomAvatarUrl(mx, room, 96, authenticated)
            }
            renderFallback={() =>
              direct ? (
                <Text as="span" size="H5">
                  {nameInitials(room.name)}
                </Text>
              ) : (
                <RoomIcon size="200" joinRule={room.getJoinRule()} roomType={room.getType()} />
              )
            }
          />
        </Avatar>
        <span>
          <span className={css.StartLine}>
            <span className={css.StartName}>{room.name}</span>
            <span className={classNames(css.StartMeta, css.StartGrow)}>{spaceName}</span>
            {timestamp !== undefined && (
              <time
                className={classNames(css.StartMeta, css.StartFixed)}
                dateTime={new Date(timestamp).toISOString()}
              >
                {formatConversationTime(
                  timestamp,
                  now,
                  i18n.language,
                  t('Phone.conversations.yesterday')
                )}
              </time>
            )}
          </span>
          <span className={css.StartLine}>
            <span className={classNames(css.StartMeta, css.StartGrow)}>
              {sender && `${sender}: `}
              {text}
            </span>
            {unread && (
              <span role="img" aria-label={unreadLabel(unread)}>
                <UnreadBadge highlight={unread.highlight > 0} count={unread.total} />
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

/**
 * Where to pick up: what waits for you (mentions and invites, as Activity has them), then the
 * latest other conversations, rooms and people alike.
 */
export function StartLists() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const needsId = useId();
  const recentId = useId();
  const now = useMinuteNow();
  const rooms = useHomeRooms();
  const directs = useDirectRooms();
  const invites = useAtomValue(allInvitesAtom).length;
  const roomToUnread = useAtomValue(roomToUnreadAtom);
  // Sorted on every render: the revision re-renders it when activity changes.
  useRoomListRevision();
  const { needsYou, more, recent } = startRooms(
    [...rooms, ...directs].sort(factoryRoomIdByActivity(mx)),
    (id) => isRoomMentioned(roomToUnread, id)
  );
  const rows = (ids: string[]) =>
    ids.map((id) => {
      const room = mx.getRoom(id);
      return room && <StartRow key={id} room={room} now={now} />;
    });

  return (
    <>
      <section aria-labelledby={needsId}>
        <h2 id={needsId} className={css.SectionTitle}>
          {t('Desktop.shell.start.needs_you')}
        </h2>
        {needsYou.length === 0 && invites === 0 ? (
          <p className={css.Quiet}>{t('Desktop.shell.start.needs_nothing')}</p>
        ) : (
          <ul className={css.StartList}>
            {invites > 0 && (
              <li>
                <Link className={css.StartRow} data-unread to={getInboxInvitesPath()}>
                  <span className={css.InviteIcon}>
                    <Icon size="200" src={Icons.UserPlus} />
                  </span>
                  <span className={css.StartName}>
                    {t('Desktop.shell.start.invites', { count: invites })}
                  </span>
                </Link>
              </li>
            )}
            {rows(needsYou)}
          </ul>
        )}
        {more && (
          <Link className={css.TextLink} to={getInboxNotificationsPath()}>
            {t('Desktop.shell.start.see_activity')}
          </Link>
        )}
      </section>
      {recent.length > 0 && (
        <section aria-labelledby={recentId}>
          <h2 id={recentId} className={css.SectionTitle}>
            {t('Desktop.shell.start.continue')}
          </h2>
          <ul className={css.StartList}>{rows(recent)}</ul>
        </section>
      )}
    </>
  );
}
