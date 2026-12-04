import React from 'react';
import { Avatar, Box, Icon, Text } from 'folds';
import { Room, Thread } from 'matrix-js-sdk';
import { Icons } from '../../../icons';
import { UserAvatar } from '../../../components/user-avatar';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { getMemberAvatarMxc, getMemberDisplayName } from '../../../utils/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../utils/matrix';
import { useThreadInfo } from './useThreadInfo';
import { useThreadUnread } from './useThreadUnread';
import { timeAgo } from './timeAgo';
import * as css from './ThreadSummary.css';

type ThreadSummaryProps = {
  room: Room;
  thread: Thread;
  onOpen: (rootId: string) => void;
};

export function ThreadSummary({ room, thread, onOpen }: ThreadSummaryProps) {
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
      aria-label={`Open thread with ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}${
        unread ? ', unread replies' : ''
      }`}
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
                renderFallback={() => <Icon size="50" src={Icons.User} filled />}
              />
            </Avatar>
          );
        })}
      </span>
      <Text as="span" size="T300" className={css.ThreadSummaryCount}>
        {replyCount} {replyCount === 1 ? 'reply' : 'replies'}
      </Text>
      {lastReply && (
        <Text as="span" size="T200" priority="300" truncate>
          Last reply {timeAgo(lastReply.getTs())}
        </Text>
      )}
    </Box>
  );
}
