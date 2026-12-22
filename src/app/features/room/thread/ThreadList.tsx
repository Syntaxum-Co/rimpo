import { useTranslation } from 'react-i18next';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Chip,
  Header,
  Icon,
  IconButton,
  Scroll,
  Spinner,
  Text,
  Tooltip,
  TooltipProvider,
  config,
} from 'folds';
import { Room, Thread, ThreadEvent } from 'matrix-js-sdk';
import classNames from 'classnames';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useRoomName } from '../../../hooks/useRoomMeta';
import { useIsDirectRoom } from '../../../hooks/useRoom';
import { getMemberDisplayName } from '../../../utils/room';
import { messagePreviewText } from '../../../utils/previewText';
import { getMxIdLocalPart } from '../../../utils/matrix';
import { ContainerColor } from '../../../styles/ContainerColor.css';
import { ThreadListFilter } from './useThreadParams';
import { timeAgo } from './timeAgo';
import { useThreadUnread } from './useThreadUnread';
import { ThreadUnreadDot } from './ThreadSummary.css';
import * as panelCss from './ThreadPanel.css';
import * as css from './ThreadList.css';

const getLastActivity = (thread: Thread): number =>
  thread.replyToEvent?.getTs() ?? thread.rootEvent?.getTs() ?? 0;

/** All threads the SDK knows for a room, most recent activity first. */
const useRoomThreads = (room: Room): { threads: Thread[]; loading: boolean } => {
  const [threads, setThreads] = useState(() => room.getThreads());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const update = () => setThreads([...room.getThreads()]);
    room.on(ThreadEvent.New, update);
    room.on(ThreadEvent.Update, update);
    room.on(ThreadEvent.NewReply, update);
    room.on(ThreadEvent.Delete, update);
    room
      .fetchRoomThreads()
      .catch(() => undefined)
      .finally(() => {
        if (!alive) return;
        update();
        setLoading(false);
      });
    return () => {
      alive = false;
      room.removeListener(ThreadEvent.New, update);
      room.removeListener(ThreadEvent.Update, update);
      room.removeListener(ThreadEvent.NewReply, update);
      room.removeListener(ThreadEvent.Delete, update);
    };
  }, [room]);

  const sorted = useMemo(
    () => [...threads].sort((a, b) => getLastActivity(b) - getLastActivity(a)),
    [threads]
  );
  return { threads: sorted, loading };
};

type ThreadListItemProps = {
  room: Room;
  thread: Thread;
  onOpen: (rootId: string) => void;
};

function ThreadListItem({ room, thread, onOpen }: ThreadListItemProps) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const unread = useThreadUnread(mx, room, thread);
  const root = thread.rootEvent;
  const senderId = root?.getSender() ?? '';
  const author = getMemberDisplayName(room, senderId) ?? getMxIdLocalPart(senderId) ?? senderId;
  const body = root ? messagePreviewText(root.getContent()) : undefined;
  const replyCount = thread.length;
  const lastActivity = getLastActivity(thread);

  return (
    <Box
      as="button"
      type="button"
      className={css.ThreadListItem}
      direction="Column"
      gap="100"
      onClick={() => onOpen(thread.id)}
    >
      <Box alignItems="Center" gap="200">
        <Box grow="Yes" style={{ minWidth: 0 }}>
          <Text as="span" size="T300" truncate style={{ fontWeight: config.fontWeight.W600 }}>
            {author}
          </Text>
        </Box>
        {unread && (
          <span
            className={ThreadUnreadDot}
            data-thread-unread
            role="img"
            aria-label={t('Room.thread.unread')}
          />
        )}
      </Box>
      <Text as="span" size="T300" className={css.ThreadListExcerpt}>
        {body ?? t('Room.saved.unavailable')}
      </Text>
      <Text as="span" size="T200" priority="300" className={css.ThreadListMeta}>
        {t('Phone.thread.replies', { count: replyCount })}
        {lastActivity > 0 &&
          ` · ${t('Desktop.thread.last_reply', {
            time: timeAgo(lastActivity, undefined, i18n.language),
          })}`}
      </Text>
    </Box>
  );
}

type ThreadListProps = {
  room: Room;
  filter: ThreadListFilter;
  onFilterChange: (filter: ThreadListFilter) => void;
  onOpenThread: (rootId: string) => void;
  onClose: () => void;
  fullScreen?: boolean;
};

export function ThreadList({
  room,
  filter,
  onFilterChange,
  onOpenThread,
  onClose,
  fullScreen,
}: ThreadListProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const roomName = useRoomName(room);
  const direct = useIsDirectRoom();
  const { threads, loading } = useRoomThreads(room);
  const myUserId = mx.getUserId();

  const visible =
    filter === 'mine'
      ? threads.filter(
          (thread) =>
            thread.hasCurrentUserParticipated || thread.rootEvent?.getSender() === myUserId
        )
      : threads;

  return (
    <Box
      className={classNames(
        panelCss.ThreadPanel,
        fullScreen && panelCss.ThreadPanelFullScreen,
        ContainerColor({ variant: 'Surface' })
      )}
      direction="Column"
      shrink="No"
      role="complementary"
      aria-label={t('Desktop.room.threads')}
    >
      <Header className={panelCss.ThreadPanelHeader} variant="Background" size="600">
        <Box grow="Yes" alignItems="Center" gap="200">
          {fullScreen && (
            <IconButton variant="Background" onClick={onClose} aria-label={t('Room.thread.back')}>
              <Icon src={Icons.ArrowLeft} />
            </IconButton>
          )}
          <Box grow="Yes" direction="Column" style={{ minWidth: 0 }}>
            <Text size="H5" truncate>
              {t('Desktop.room.threads')}
            </Text>
            <Text size="T200" priority="300" truncate>
              {direct ? roomName : `#${roomName}`}
            </Text>
          </Box>
          {!fullScreen && (
            <TooltipProvider
              position="Bottom"
              align="End"
              offset={4}
              tooltip={
                <Tooltip>
                  <Text>{t('Desktop.thread.close')}</Text>
                </Tooltip>
              }
            >
              {(triggerRef) => (
                <IconButton
                  ref={triggerRef}
                  variant="Background"
                  onClick={onClose}
                  aria-label={t('Room.info.close')}
                >
                  <Icon src={Icons.Cross} />
                </IconButton>
              )}
            </TooltipProvider>
          )}
        </Box>
      </Header>
      <Box gap="200" style={{ padding: `${config.space.S300} ${config.space.S300} 0` }}>
        <Chip
          variant={filter === 'all' ? 'Primary' : 'Surface'}
          aria-pressed={filter === 'all'}
          outlined={filter !== 'all'}
          radii="Pill"
          onClick={() => onFilterChange('all')}
        >
          <Text size="T200">{t('Desktop.thread.filter_all')}</Text>
        </Chip>
        <Chip
          variant={filter === 'mine' ? 'Primary' : 'Surface'}
          aria-pressed={filter === 'mine'}
          outlined={filter !== 'mine'}
          radii="Pill"
          onClick={() => onFilterChange('mine')}
        >
          <Text size="T200">{t('Desktop.thread.filter_mine')}</Text>
        </Chip>
      </Box>
      <Box grow="Yes" direction="Column" style={{ minHeight: 0 }}>
        <Scroll size="300" hideTrack visibility="Hover">
          <Box direction="Column" gap="100" style={{ padding: config.space.S200 }}>
            {visible.map((thread) => (
              <ThreadListItem key={thread.id} room={room} thread={thread} onOpen={onOpenThread} />
            ))}
            {loading && visible.length === 0 && (
              <Box justifyContent="Center" style={{ padding: config.space.S500 }}>
                <Spinner variant="Secondary" size="200" />
              </Box>
            )}
            {!loading && visible.length === 0 && (
              <Box
                direction="Column"
                alignItems="Center"
                gap="200"
                style={{ padding: config.space.S700 }}
              >
                <Icon size="400" src={Icons.Thread} />
                <Text size="H6" align="Center">
                  {t(filter === 'mine' ? 'Desktop.thread.empty_mine' : 'Desktop.thread.empty')}
                </Text>
                <Text size="T300" priority="300" align="Center">
                  {t('Desktop.thread.empty_text')}
                </Text>
              </Box>
            )}
          </Box>
        </Scroll>
      </Box>
    </Box>
  );
}
