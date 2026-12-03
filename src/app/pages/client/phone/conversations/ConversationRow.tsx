import React, { memo } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { Icons } from '../../../../icons';
import { nameInitials } from '../../../../utils/common';
import { RoomAvatar } from '../../../../components/room-avatar';
import { ListRow } from '../chrome';
import { PhoneAvatar } from './SpaceSwitcherSheet';
import * as css from './conversations.css';

type ConversationRowProps = {
  roomId: string;
  name: string;
  avatarSrc?: string;
  isDirect: boolean;
  /** "Sender: text" of the last message, or empty. */
  preview: string;
  /** Formatted time of the last message, if any. */
  time?: string;
  dateTime?: string;
  /** Unread messages (0 when read or muted). */
  unreadCount: number;
  muted: boolean;
  /** The other person in a direct chat is an agent. */
  agent: boolean;
  onOpen: (roomId: string) => void;
  onLongPress: (roomId: string) => void;
};

/**
 * A 72 dp conversation: avatar, name, last message, time and unread count. Props are plain
 * values computed by the list, so a row only re-renders when what it shows changed.
 */
export const ConversationRow = memo(
  ({
    roomId,
    name,
    avatarSrc,
    isDirect,
    preview,
    time,
    dateTime,
    unreadCount,
    muted,
    agent,
    onOpen,
    onLongPress,
  }: ConversationRowProps) => {
    const unread = unreadCount > 0;
    return (
      <ListRow
        leading={
          <PhoneAvatar size={48} shape={isDirect ? 'circle' : 'square'}>
            <RoomAvatar roomId={roomId} src={avatarSrc} renderFallback={() => nameInitials(name)} />
          </PhoneAvatar>
        }
        title={
          <span className={css.rowName}>
            <span className={classNames(css.rowNameText, unread && css.rowNameUnread)}>{name}</span>
            {agent && <span className={css.aiTag}>AI</span>}
          </span>
        }
        subtitle={preview || undefined}
        trailing={
          <span className={css.rowMeta}>
            {time && (
              <time
                className={classNames(css.rowTime, unread && css.rowTimeUnread)}
                dateTime={dateTime}
              >
                {time}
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
        onClick={() => onOpen(roomId)}
        onLongPress={() => onLongPress(roomId)}
      />
    );
  }
);
ConversationRow.displayName = 'ConversationRow';
