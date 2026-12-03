import React from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { Room } from 'matrix-js-sdk';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { nameInitials } from '../../../../utils/common';
import { getDirectRoomAvatarUrl, getRoomAvatarUrl } from '../../../../utils/room';
import { RoomAvatar } from '../../../../components/room-avatar';
import { ListRow } from '../chrome';
import { formatConversationTime } from '../data/conversations';
import { usePreview } from '../hooks/usePreview';
import { PhoneAvatar } from './SpaceSwitcherSheet';
import * as css from './conversations.css';

type ConversationRowProps = {
  room: Room;
  isDirect: boolean;
  /** Unread messages (0 when read or muted). */
  unreadCount: number;
  muted: boolean;
  /** The other person in a direct chat is an agent. */
  agent: boolean;
  now: number;
  onOpen: (roomId: string) => void;
  onLongPress: (roomId: string) => void;
};

/** A 72 dp conversation: avatar, name, last message, time and unread count. */
export function ConversationRow({
  room,
  isDirect,
  unreadCount,
  muted,
  agent,
  now,
  onOpen,
  onLongPress,
}: ConversationRowProps) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const preview = usePreview(room, isDirect);
  const unread = unreadCount > 0;
  const src = isDirect
    ? getDirectRoomAvatarUrl(mx, room, 96, authenticated)
    : getRoomAvatarUrl(mx, room, 96, authenticated);

  return (
    <ListRow
      leading={
        <PhoneAvatar size={48} shape={isDirect ? 'circle' : 'square'}>
          <RoomAvatar
            roomId={room.roomId}
            src={src}
            renderFallback={() => nameInitials(room.name)}
          />
        </PhoneAvatar>
      }
      title={
        <span className={css.rowName}>
          <span className={classNames(css.rowNameText, unread && css.rowNameUnread)}>
            {room.name}
          </span>
          {agent && <span className={css.aiTag}>AI</span>}
        </span>
      }
      subtitle={preview.text || undefined}
      trailing={
        <span className={css.rowMeta}>
          {preview.timestamp !== undefined && (
            <time
              className={classNames(css.rowTime, unread && css.rowTimeUnread)}
              dateTime={new Date(preview.timestamp).toISOString()}
            >
              {formatConversationTime(preview.timestamp, now)}
            </time>
          )}
          <span className={css.rowIndicators}>
            {muted && (
              <span role="img" aria-label="Muted" className={css.mutedIcon}>
                <Icon src={Icons.BellOff} size="100" />
              </span>
            )}
            {unread && (
              <span className={css.badge} aria-label={`${unreadCount} unread`}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </span>
        </span>
      }
      onClick={() => onOpen(room.roomId)}
      onLongPress={() => onLongPress(room.roomId)}
    />
  );
}
