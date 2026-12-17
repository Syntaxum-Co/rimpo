import React from 'react';
import { Avatar, Box, Text } from 'folds';
import { Room, Thread } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { UserAvatar } from '../../../components/user-avatar';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { getMemberAvatarMxc, getMemberDisplayName } from '../../../utils/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../utils/matrix';
import { nameInitials } from '../../../utils/common';
import { useThreadInfo } from './useThreadInfo';
import { useThreadUnread } from './useThreadUnread';
import { timeAgo } from './timeAgo';
import * as css from './ThreadSummary.css';

type ThreadSummaryProps = {
  room: Room;
  thread: Thread;
  onOpen: (rootId: string) => void;
  /** Phones: one line of stacked faces and the translated reply count, sized for touch. */
  phone?: boolean;
};

const PHONE_FACES = 3;

/** The phone summary: stacked 20 dp faces of the repliers, then "N replies" in mint. */
function PhoneThreadSummary({ room, thread, onOpen }: Omit<ThreadSummaryProps, 'phone'>) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const { replyCount, participants } = useThreadInfo(thread);
  const unread = useThreadUnread(mx, room, thread);

  if (replyCount === 0) return null;

  const label = unread
    ? t('Phone.thread.open_unread', { count: replyCount })
    : t('Phone.thread.open', { count: replyCount });

  return (
    <button
      type="button"
      className={css.PhoneThreadSummary}
      onClick={() => onOpen(thread.id)}
      // The row's long-press must not start under the summary.
      onPointerDown={(evt) => evt.stopPropagation()}
      aria-label={label}
    >
      <span className={css.PhoneThreadFaces} aria-hidden>
        {participants.slice(0, PHONE_FACES).map((userId) => {
          const name = getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId;
          const avatarMxc = getMemberAvatarMxc(room, userId);
          return (
            <span key={userId} className={css.PhoneThreadFace} data-thread-face>
              <UserAvatar
                userId={userId}
                src={
                  avatarMxc
                    ? mxcUrlToHttp(mx, avatarMxc, useAuthentication, 40, 40, 'crop') ?? undefined
                    : undefined
                }
                alt={name}
                renderFallback={() => (
                  <span className={css.PhoneThreadInitial}>{nameInitials(name)}</span>
                )}
              />
            </span>
          );
        })}
      </span>
      <span className={css.PhoneThreadCount} data-thread-count>
        {t('Phone.thread.replies', { count: replyCount })}
      </span>
      {unread && <span className={css.ThreadUnreadDot} data-thread-unread aria-hidden />}
    </button>
  );
}

function DesktopThreadSummary({ room, thread, onOpen }: Omit<ThreadSummaryProps, 'phone'>) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const { replyCount, lastReply, participants } = useThreadInfo(thread);
  const unread = useThreadUnread(mx, room, thread);

  if (replyCount === 0) return null;

  return (
    <Box
      as="button"
      type="button"
      className={css.ThreadSummary}
      alignItems="Center"
      gap="200"
      onClick={() => onOpen(thread.id)}
      aria-label={
        unread
          ? t('Phone.thread.open_unread', { count: replyCount })
          : t('Phone.thread.open', { count: replyCount })
      }
    >
      {unread && <span className={css.ThreadUnreadDot} data-thread-unread aria-hidden />}
      <span className={css.ThreadSummaryAvatars}>
        {participants.slice(0, 3).map((userId) => {
          const name = getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId;
          const avatarMxc = getMemberAvatarMxc(room, userId);
          return (
            <Avatar key={userId} size="200" className={css.ThreadSummaryAvatar}>
              <UserAvatar
                userId={userId}
                src={
                  avatarMxc
                    ? mxcUrlToHttp(mx, avatarMxc, useAuthentication, 40, 40, 'crop') ?? undefined
                    : undefined
                }
                alt={name}
              />
            </Avatar>
          );
        })}
      </span>
      <Text as="span" size="T300" className={css.ThreadSummaryCount}>
        {t('Phone.thread.replies', { count: replyCount })}
      </Text>
      {lastReply && (
        <Text as="span" size="T200" priority="300" truncate>
          {t('Desktop.thread.last_reply', {
            time: timeAgo(lastReply.getTs(), Date.now(), i18n.language),
          })}
        </Text>
      )}
    </Box>
  );
}

export function ThreadSummary({ room, thread, onOpen, phone }: ThreadSummaryProps) {
  if (phone) return <PhoneThreadSummary room={room} thread={thread} onOpen={onOpen} />;
  return <DesktopThreadSummary room={room} thread={thread} onOpen={onOpen} />;
}
