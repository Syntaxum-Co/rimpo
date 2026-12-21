import React, { useId } from 'react';
import classNames from 'classnames';
import { useAtomValue } from 'jotai';
import { Avatar, Text } from 'folds';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Room } from 'matrix-js-sdk';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { RoomAvatar, RoomIcon } from '../../../components/room-avatar';
import { UserInitial } from '../../../components/user-avatar';
import { UnreadBadge, useUnreadLabel } from '../../../components/unread-badge';
import { mDirectAtom } from '../../../state/mDirectList';
import { roomToParentsAtom } from '../../../state/room/roomToParents';
import { roomToUnreadAtom } from '../../../state/room/roomToUnread';
import { getCanonicalAliasOrRoomId } from '../../../utils/matrix';
import { getDirectRoomAvatarUrl, getOrphanParents, getRoomAvatarUrl } from '../../../utils/room';
import { factoryRoomIdByActivity } from '../../../utils/sort';
import { getDirectRoomPath, getHomeRoomPath } from '../../pathUtils';
import { useDirectRooms } from '../direct/useDirectRooms';
import { useHomeRooms } from '../home/useHomeRooms';
import { formatConversationTime } from '../phone/data/conversations';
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
                <UserInitial name={room.name} />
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

function StartSection({ title, rooms, more }: { title: string; rooms: Room[]; more?: string }) {
  const id = useId();
  const now = useMinuteNow();
  if (rooms.length === 0) return null;
  return (
    <section className={css.Card} aria-labelledby={id}>
      <div className={css.StartHeader}>
        <Text as="h2" id={id} size="H6">
          {title}
        </Text>
      </div>
      <ul className={css.StartList}>
        {rooms.map((room) => (
          <StartRow key={room.roomId} room={room} now={now} />
        ))}
      </ul>
      {more && <p className={css.StartMore}>{more}</p>}
    </section>
  );
}

/** Where to pick up: unread conversations, then the latest others, rooms and people alike. */
export function StartLists() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const rooms = useHomeRooms();
  const directs = useDirectRooms();
  const roomToUnread = useAtomValue(roomToUnreadAtom);
  // Sorted on every render: the revision re-renders it when activity changes.
  useRoomListRevision();
  const { unread, moreUnread, recent } = startRooms(
    [...rooms, ...directs].sort(factoryRoomIdByActivity(mx)),
    (id) => roomToUnread.has(id)
  );
  const toRooms = (ids: string[]) => ids.flatMap((id) => mx.getRoom(id) ?? []);

  return (
    <div className={css.StartGrid}>
      <StartSection
        title={t('Desktop.shell.start.unread')}
        rooms={toRooms(unread)}
        more={
          moreUnread > 0 ? t('Desktop.shell.start.more_unread', { count: moreUnread }) : undefined
        }
      />
      <StartSection title={t('Desktop.shell.start.recent')} rooms={toRooms(recent)} />
    </div>
  );
}
