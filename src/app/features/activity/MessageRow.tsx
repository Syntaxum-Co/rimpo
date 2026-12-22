import React, { memo, useEffect, useReducer, useState } from 'react';
import classNames from 'classnames';
import { Icon, IconSrc } from 'folds';
import { useAtomValue } from 'jotai';
import { INotification, MatrixEvent, MatrixEventEvent, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { mDirectAtom } from '../../state/mDirectList';
import { getMemberAvatarMxc, getMemberDisplayName, trimReplyFromBody } from '../../utils/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../utils/matrix';
import { PreviewInput, PreviewLabels, previewParts } from '../../pages/client/phone/data/preview';
import { previewInputFor } from '../../pages/client/phone/hooks/usePreview';
import { mentionKind, MentionKind, rawPreviewInput } from './data';
import { ActivityRow } from './ActivityRow';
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

const KIND: Record<MentionKind['kind'], { icon: IconSrc; label: string }> = {
  mention: { icon: Icons.Mention, label: 'Pages.activity.context_mention' },
  reply: { icon: Icons.ReplyArrow, label: 'Pages.activity.context_reply' },
  thread: { icon: Icons.Thread, label: 'Pages.activity.context_thread' },
};

/** Where the message is: its room, or "Direct message" (the person is on the next line). */
const useContextLine = (
  room: Room | null,
  kind: MentionKind['kind'],
  mention: boolean,
  count: number
): { icon: IconSrc; text: string } => {
  const { t } = useTranslation();
  const direct = useAtomValue(mDirectAtom).has(room?.roomId ?? '');
  const name = room?.name ?? '';
  if (direct) {
    return { icon: Icons.User, text: t('Pages.activity.context_direct', { count }) };
  }
  if (mention || kind === 'thread') {
    return { icon: KIND[kind].icon, text: t(KIND[kind].label, { room: name }) };
  }
  return { icon: Icons.Hash, text: t('Pages.activity.context_messages', { count, room: name }) };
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

type MessageRowProps = {
  notification: INotification;
  mention: boolean;
  /** How many messages the row stands for. */
  count?: number;
  unread: boolean;
  selected?: boolean;
  agent: boolean;
  now: number;
  labels: PreviewLabels;
  onOpen: (notification: INotification, kind: MentionKind) => void;
  onMarkRead: (roomIds: string[]) => Promise<void>;
};

/** A mention, a reply, or the newest of a room's messages. */
function MessageRowView({
  notification,
  mention,
  count = 1,
  unread,
  selected,
  agent,
  now,
  labels,
  onOpen,
  onMarkRead,
}: MessageRowProps) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const { t } = useTranslation();
  const [marking, setMarking] = useState(false);
  const { event } = notification;
  const room = mx.getRoom(notification.room_id);
  const local = room?.findEventById(event.event_id);
  useDecryption(local);
  const kind = mentionKind(event.content);
  const context = useContextLine(room, kind.kind, mention, count);
  if (!room) return null;

  const person =
    getMemberDisplayName(room, event.sender) ?? getMxIdLocalPart(event.sender) ?? event.sender;
  const avatarMxc = getMemberAvatarMxc(room, event.sender);
  const input = excerptInput(notification, local, person, mx.getSafeUserId());

  const markRead = () => {
    if (marking) return;
    setMarking(true);
    // A failure leaves the row unread, which says it already.
    onMarkRead([room.roomId])
      .catch(() => undefined)
      .finally(() => setMarking(false));
  };

  return (
    <ActivityRow
      avatar={{
        userId: event.sender,
        src: avatarMxc
          ? mxcUrlToHttp(mx, avatarMxc, authenticated, 96, 96, 'crop') ?? undefined
          : undefined,
      }}
      contextIcon={context.icon}
      context={context.text}
      ts={event.origin_server_ts}
      now={now}
      person={person}
      agent={agent}
      text={input === 'deleted' ? t('Phone.activity.deleted') : previewParts(input, labels).text}
      unread={unread}
      attention={mention}
      selected={selected}
      onOpen={() => onOpen(notification, kind)}
      action={
        unread && (
          <button
            type="button"
            className={classNames(css.rowAction)}
            aria-label={t('Pages.activity.mark_read_in', { room: room.name })}
            title={t('Pages.activity.mark_read')}
            aria-disabled={marking}
            onClick={markRead}
          >
            <Icon src={Icons.Check} size="200" />
          </button>
        )
      }
    />
  );
}

export const MessageRow = memo(MessageRowView);
