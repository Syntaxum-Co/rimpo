import React, { useEffect, useReducer, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Icon, IconButton } from 'folds';
import { useAtomValue } from 'jotai';
import { EventType, MatrixEventEvent, RoomEvent, RelationType } from 'matrix-js-sdk';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { mDirectAtom } from '../../../state/mDirectList';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { roomToUnreadAtom } from '../../../state/room/roomToUnread';
import { nameInitials } from '../../../utils/common';
import { getCanonicalAliasOrRoomId, mxcUrlToHttp } from '../../../utils/matrix';
import { factoryRoomIdByActivity } from '../../../utils/sort';
import { RoomAvatar } from '../../../components/room-avatar';
import { getDirectRoomPath, getHomeRoomPath, getHomeSearchPath } from '../../pathUtils';
import * as css from './mobile.css';

const FILTERS = ['All', 'Unread', 'People', 'Rooms', 'Favorites'] as const;
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

export function MobileConversations() {
  const mx = useMatrixClient();
  const authenticatedMedia = useMediaAuthentication();
  const ids = useAtomValue(allRoomsAtom);
  const direct = useAtomValue(mDirectAtom);
  const unread = useAtomValue(roomToUnreadAtom);
  const [filter, setFilter] = useState<typeof FILTERS[number]>('All');
  const [, refresh] = useReducer((revision: number) => revision + 1, 0);

  useEffect(() => {
    mx.on(RoomEvent.Timeline, refresh);
    mx.on(RoomEvent.AccountData, refresh);
    mx.on(RoomEvent.Name, refresh);
    mx.on(MatrixEventEvent.Decrypted, refresh);
    return () => {
      mx.off(RoomEvent.Timeline, refresh);
      mx.off(RoomEvent.AccountData, refresh);
      mx.off(RoomEvent.Name, refresh);
      mx.off(MatrixEventEvent.Decrypted, refresh);
    };
  }, [mx]);

  const today = new Date().toDateString();
  const rooms = [...ids].sort(factoryRoomIdByActivity(mx)).flatMap((id) => {
    const room = mx.getRoom(id);
    if (!room || room.isSpaceRoom()) return [];
    if (filter === 'Unread' && !unread.has(id)) return [];
    if (filter === 'People' && !direct.has(id)) return [];
    if (filter === 'Rooms' && direct.has(id)) return [];
    if (filter === 'Favorites' && !room.tags['m.favourite']) return [];
    return [room];
  });

  return (
    <section className={css.Conversations} aria-label="Conversations">
      <header className={css.Header}>
        <h1 className={css.Title}>Conversations</h1>
        <IconButton as={Link} to={getHomeSearchPath()} aria-label="Search messages">
          <Icon src={Icons.Search} />
        </IconButton>
      </header>
      <div className={css.Filters} role="group" aria-label="Filter conversations">
        {FILTERS.map((item) => (
          <button
            type="button"
            key={item}
            className={css.Filter}
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <div className={css.List}>
        {rooms.length === 0 && <p className={css.Empty}>No conversations in this view.</p>}
        {rooms.map((room) => {
          const id = room.roomId;
          const events = room.getLiveTimeline().getEvents();
          const last = events
            .slice()
            .reverse()
            .find(
              (event) =>
                (event.getType() === EventType.RoomMessage ||
                  event.getType() === EventType.RoomMessageEncrypted) &&
                !event.isRedacted() &&
                !event.isRelation(RelationType.Replace)
            );
          const date = last?.getDate();
          const body: unknown = last?.getContent().body;
          let preview = typeof body === 'string' ? body : 'Open conversation';
          if (last?.getType() === EventType.RoomMessageEncrypted) preview = 'Encrypted message';
          const avatar =
            room.getAvatarFallbackMember()?.getMxcAvatarUrl() ?? room.getMxcAvatarUrl();
          const avatarUrl = avatar
            ? mxcUrlToHttp(mx, avatar, authenticatedMedia, 96, 96, 'crop') ?? undefined
            : undefined;
          const path = (direct.has(id) ? getDirectRoomPath : getHomeRoomPath)(
            getCanonicalAliasOrRoomId(mx, id)
          );

          return (
            <Link className={css.Row} key={id} to={path}>
              <Avatar size="500" radii="Pill" className={css.Avatar}>
                <RoomAvatar
                  roomId={id}
                  src={avatarUrl}
                  renderFallback={() => <span>{nameInitials(room.name)}</span>}
                />
              </Avatar>
              <span className={css.Summary}>
                <strong className={css.Name}>{room.name}</strong>
                <span className={css.Preview}>{preview}</span>
              </span>
              <span className={css.Meta}>
                {date && (
                  <time dateTime={date.toISOString()}>
                    {today === date.toDateString()
                      ? timeFormat.format(date)
                      : dateFormat.format(date)}
                  </time>
                )}
                {unread.has(id) && <span aria-label="Unread" className={css.Unread} />}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
