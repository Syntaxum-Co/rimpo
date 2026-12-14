import React, { memo } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { Presence, useUserPresence } from '../../../../hooks/useUserPresence';
import { ListRow } from '../chrome';
import { PhoneAvatar, TintedInitials } from '../chrome/PhoneAvatar';
import * as css from './conversations.css';
import { RoomAvatar } from '../../../../components/room-avatar';

type ConversationRowProps = {
  roomId: string;
  name: string;
  avatarSrc?: string;
  isDirect: boolean;
  /** The other person of a direct chat, for the presence dot. */
  dmUserId?: string;
  /** The last message's sender, shown in bold, when the preview names one. */
  sender?: string;
  /** The last message's text, or empty. */
  preview: string;
  /** Formatted time of the last message, if any. */
  time?: string;
  dateTime?: string;
  /** The room has unread messages, counted or not (false when read or muted). */
  unread: boolean;
  /** Unread messages the server counts; 0 with `unread` shows a dot. */
  unreadCount: number;
  /** Some unread messages mention you. */
  mention: boolean;
  muted: boolean;
  /** An agent is a member of the room. */
  agent: boolean;
  onOpen: (roomId: string) => void;
  onLongPress: (roomId: string) => void;
};

function PresenceDot({ userId }: { userId: string }) {
  const presence = useUserPresence(userId);
  if (presence?.presence !== Presence.Online) return null;
  return <span className={css.presenceDot} aria-hidden />;
}

/**
 * A 72 dp conversation: avatar, then the name and time over the last message and its count.
 * Props are plain values computed by the list, so a row only re-renders when what it shows
 * changed.
 */
export const ConversationRow = memo(
  ({
    roomId,
    name,
    avatarSrc,
    isDirect,
    dmUserId,
    sender,
    preview,
    time,
    dateTime,
    unread,
    unreadCount,
    mention,
    muted,
    agent,
    onOpen,
    onLongPress,
  }: ConversationRowProps) => {
    const { t } = useTranslation();
    const counted = unreadCount > 0;
    const count = unreadCount > 99 ? '99+' : String(unreadCount);
    return (
      <ListRow
        leading={
          <span className={css.rowAvatar}>
            <PhoneAvatar size={48} shape={isDirect ? 'circle' : 'square'}>
              <RoomAvatar
                roomId={roomId}
                src={avatarSrc}
                renderFallback={() => <TintedInitials id={roomId} name={name} />}
              />
            </PhoneAvatar>
            {agent && (
              <span className={css.agentTag} aria-hidden>
                <Icon className={css.agentTagIcon} src={Icons.Bot} size="Inherit" />
              </span>
            )}
            {isDirect && dmUserId && <PresenceDot userId={dmUserId} />}
          </span>
        }
        title={
          <span className={css.rowLine}>
            <span className={css.rowName}>
              {name}
              {agent && <span className={css.srOnly}>, {t('Phone.conversations.agent')}</span>}
            </span>
            {time && (
              <time
                className={classNames(css.rowTime, unread && css.rowTimeUnread)}
                dateTime={dateTime}
              >
                {time}
              </time>
            )}
          </span>
        }
        subtitle={
          <span className={css.rowLine}>
            <span className={css.rowPreview}>
              {sender && <span className={css.rowSender}>{sender}: </span>}
              {preview}
            </span>
            {(muted || unread) && (
              <span className={css.rowIndicators}>
                {muted && (
                  <span
                    role="img"
                    aria-label={t('Phone.conversations.muted')}
                    className={css.mutedIcon}
                  >
                    <Icon src={Icons.BellOff} size="100" />
                  </span>
                )}
                {unread && !counted && (
                  <span
                    role="img"
                    className={css.unreadDot}
                    aria-label={t('Phone.conversations.unread_dot')}
                  />
                )}
                {counted && (
                  <span
                    className={classNames(css.badge, mention && css.badgeMention)}
                    aria-label={t(
                      mention ? 'Phone.conversations.unread_mention' : 'Phone.conversations.unread',
                      { count: unreadCount }
                    )}
                  >
                    {mention ? '@' : count}
                  </span>
                )}
              </span>
            )}
          </span>
        }
        onClick={() => onOpen(roomId)}
        onLongPress={() => onLongPress(roomId)}
      />
    );
  }
);
ConversationRow.displayName = 'ConversationRow';
