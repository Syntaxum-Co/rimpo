import React, { memo, useEffect, useReducer } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { INotification, MatrixEvent, MatrixEventEvent } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { getMemberDisplayName, trimReplyFromBody } from '../../../../utils/room';
import { getMxIdLocalPart } from '../../../../utils/matrix';
import { ListRow } from '../chrome';
import { RoomRowAvatar } from '../chrome/RoomRowAvatar';
import { mentionKind, MentionKind, rawPreviewInput } from '../data/activity';
import { formatConversationTime } from '../data/conversations';
import { PreviewInput, PreviewLabels, previewParts } from '../data/preview';
import { previewInputFor } from '../hooks/usePreview';
import * as listCss from '../conversations/conversations.css';
import * as css from './activity.css';

/** What the row shows of the event: the room's decrypted copy when it has one. */
const excerptInput = (
  notification: INotification,
  local: MatrixEvent | undefined,
  senderName: string,
  ownUserId: string
): PreviewInput | 'deleted' => {
  if (!local) return rawPreviewInput(notification.event, senderName, ownUserId);
  if (local.isRedacted()) return 'deleted';
  const input = previewInputFor(local, ownUserId, false);
  return input.body ? { ...input, body: trimReplyFromBody(input.body) } : input;
};

const KIND_ICON: Partial<Record<MentionKind['kind'], typeof Icons.Thread>> = {
  thread: Icons.Thread,
  reply: Icons.ReplyArrow,
};

const KIND_LABEL: Partial<Record<MentionKind['kind'], string>> = {
  thread: 'Phone.activity.kind_thread',
  reply: 'Phone.activity.kind_reply',
};

type MentionRowProps = {
  notification: INotification;
  /** "#name" for rooms, the person's name for direct messages. */
  roomLabel: string;
  unread: boolean;
  now: number;
  labels: PreviewLabels;
  onOpen: (notification: INotification, kind: MentionKind) => void;
};

/** Re-renders when the room's copy of the event is decrypted (memo keeps the list out). */
const useDecryption = (local: MatrixEvent | undefined) => {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!local || !local.isEncrypted()) return undefined;
    local.on(MatrixEventEvent.Decrypted, bump);
    return () => {
      local.off(MatrixEventEvent.Decrypted, bump);
    };
  }, [local]);
};

/**
 * A mention or reply: the room's avatar, "Sender in #room" and the time, then the excerpt.
 * Undecryptable messages read "Encrypted message". Unread ones carry a coral dot. Props are
 * plain values and stable objects, so a refresh that changed nothing re-renders no row.
 */
function MentionRowView({ notification, roomLabel, unread, now, labels, onOpen }: MentionRowProps) {
  const mx = useMatrixClient();
  const { t, i18n } = useTranslation();
  const { event } = notification;
  const room = mx.getRoom(notification.room_id);
  const local = room?.findEventById(event.event_id);
  useDecryption(local);
  if (!room) return null;

  const senderName =
    getMemberDisplayName(room, event.sender) ?? getMxIdLocalPart(event.sender) ?? event.sender;
  const input = excerptInput(notification, local, senderName, mx.getSafeUserId());
  const excerpt =
    input === 'deleted' ? t('Phone.activity.deleted') : previewParts(input, labels).text;
  const kind = mentionKind(event.content);
  const kindIcon = KIND_ICON[kind.kind];
  const kindLabel = KIND_LABEL[kind.kind];
  const time = formatConversationTime(
    event.origin_server_ts,
    now,
    i18n.language,
    t('Phone.conversations.yesterday')
  );

  return (
    <ListRow
      leading={<RoomRowAvatar roomId={room.roomId} />}
      title={
        <span className={listCss.rowLine}>
          <span className={css.titleText}>
            <span className={css.sender}>{senderName}</span>
            <span className={css.titleContext}>
              {t('Phone.activity.in_room', { room: roomLabel })}
            </span>
          </span>
          <time
            className={classNames(listCss.rowTime, unread && css.timeUnread)}
            dateTime={new Date(event.origin_server_ts).toISOString()}
          >
            {time}
          </time>
        </span>
      }
      subtitle={
        <span className={listCss.rowLine}>
          <span className={classNames(css.excerpt, unread && css.excerptUnread)}>
            {kindIcon && kindLabel && (
              <span className={css.kindIcon} role="img" aria-label={t(kindLabel)}>
                <Icon src={kindIcon} size="Inherit" />
              </span>
            )}
            <span className={css.excerptText}>{excerpt}</span>
          </span>
          {unread && (
            <span
              data-unread
              className={css.unreadDot}
              role="img"
              aria-label={t('Phone.activity.unread')}
            />
          )}
        </span>
      }
      onClick={() => onOpen(notification, kind)}
    />
  );
}

export const MentionRow = memo(MentionRowView);
