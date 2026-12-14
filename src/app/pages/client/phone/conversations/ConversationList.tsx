import React, { ReactNode, useMemo, useRef } from 'react';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useClientConfig } from '../../../../hooks/useClientConfig';
import {
  getRoomNotificationMode,
  RoomNotificationMode,
  useRoomsNotificationPreferencesContext,
} from '../../../../hooks/useRoomsNotificationPreferences';
import { mDirectAtom } from '../../../../state/mDirectList';
import { roomToUnreadAtom } from '../../../../state/room/roomToUnread';
import { getDirectRoomAvatarUrl, getRoomAvatarUrl } from '../../../../utils/room';
import { VirtualTile } from '../../../../components/virtualizer';
import { SkeletonRows } from '../chrome';
import {
  ConversationItem,
  formatConversationTime,
  isRoomMentioned,
  isRoomUnread,
  unreadCountOf,
} from '../data/conversations';
import { roomPreview } from '../hooks/usePreview';
import { usePreviewLabels } from '../hooks/usePreviewLabels';
import { ConversationRow } from './ConversationRow';
import * as css from './conversations.css';

const ROW_HEIGHT = 72;
const SECTION_HEIGHT = 34;

const SECTION_LABEL = {
  pinned: 'Phone.conversations.section_pinned',
  recent: 'Phone.conversations.section_recent',
};

/** The Matrix IDs of the configured agents, to tag the rooms they are in. */
const useAgentIds = (): string[] => {
  const { agents } = useClientConfig();
  return useMemo(
    () =>
      (Array.isArray(agents) ? agents : [])
        .map((agent) => agent?.matrixUserId)
        .filter((id): id is string => typeof id === 'string'),
    [agents]
  );
};

type ConversationListProps = {
  items: ConversationItem[];
  /** False while the room list is still being bound: skeleton rows, not the empty state. */
  ready: boolean;
  /** Shown when there are no items. */
  empty: ReactNode;
  onOpen: (roomId: string) => void;
  onLongPress: (roomId: string) => void;
};

/**
 * The virtualized rows, like Cinny's room lists: only the rows on screen (plus overscan) get
 * their preview, time and avatar computed on each list revision.
 */
export function ConversationList({
  items,
  ready,
  empty,
  onOpen,
  onLongPress,
}: ConversationListProps) {
  const mx = useMatrixClient();
  const agentIds = useAgentIds();
  const { t, i18n } = useTranslation();
  const labels = usePreviewLabels();
  const authenticated = useMediaAuthentication();
  const directs = useAtomValue(mDirectAtom);
  const unread = useAtomValue(roomToUnreadAtom);
  const preferences = useRoomsNotificationPreferencesContext();
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => (items[index].kind === 'section' ? SECTION_HEIGHT : ROW_HEIGHT),
    overscan: 10,
  });
  const ownUserId = mx.getSafeUserId();
  const now = Date.now();
  const yesterday = t('Phone.conversations.yesterday');

  return (
    <div ref={scrollRef} className={css.list}>
      {!ready && <SkeletonRows count={6} avatar="room" />}
      {ready && items.length === 0 && empty}
      <div className={css.virtualList} style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((item) => {
          const entry = items[item.index];
          if (entry.kind === 'section') {
            return (
              <VirtualTile
                key={`section-${entry.section}`}
                virtualItem={item}
                ref={virtualizer.measureElement}
              >
                <h2 className={css.sectionLabel}>{t(SECTION_LABEL[entry.section])}</h2>
              </VirtualTile>
            );
          }
          const { roomId } = entry;
          const room = mx.getRoom(roomId);
          if (!room) return null;
          const isDirect = directs.has(roomId);
          const dmUser = isDirect ? room.guessDMUserId() : undefined;
          const preview = roomPreview(room, ownUserId, isDirect, labels);
          return (
            <VirtualTile
              key={roomId}
              virtualItem={item}
              ref={virtualizer.measureElement}
              className={css.rowTile}
            >
              <ConversationRow
                roomId={roomId}
                name={room.name}
                avatarSrc={
                  isDirect
                    ? getDirectRoomAvatarUrl(mx, room, 96, authenticated)
                    : getRoomAvatarUrl(mx, room, 96, authenticated)
                }
                isDirect={isDirect}
                dmUserId={dmUser}
                sender={preview.sender}
                preview={preview.text}
                time={
                  preview.timestamp !== undefined
                    ? formatConversationTime(preview.timestamp, now, i18n.language, yesterday)
                    : undefined
                }
                dateTime={
                  preview.timestamp !== undefined
                    ? new Date(preview.timestamp).toISOString()
                    : undefined
                }
                unread={isRoomUnread(unread, roomId)}
                unreadCount={unreadCountOf(unread, roomId)}
                mention={isRoomMentioned(unread, roomId)}
                muted={getRoomNotificationMode(preferences, roomId) === RoomNotificationMode.Mute}
                agent={agentIds.some((id) => room.getMember(id)?.membership === 'join')}
                onOpen={onOpen}
                onLongPress={onLongPress}
              />
            </VirtualTile>
          );
        })}
      </div>
    </div>
  );
}
