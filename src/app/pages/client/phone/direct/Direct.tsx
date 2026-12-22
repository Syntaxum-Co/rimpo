import React, { useCallback, useState } from 'react';
import { useAtomValue } from 'jotai';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { mDirectAtom } from '../../../../state/mDirectList';
import { notesRoomIdAtom } from '../../../../state/notesRoom';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import { getCanonicalAliasOrRoomId } from '../../../../utils/matrix';
import { getDirectCreatePath, getDirectRoomPath, getHomeSearchPath } from '../../../pathUtils';
import { EmptyState, LargeHeader } from '../chrome';
import { useShellFab } from '../shellFab';
import { directRoomIds } from '../data/direct';
import { sectionConversations } from '../data/conversations';
import { useRoomListRevision } from '../hooks/usePreview';
import { useRoomListReady } from '../hooks/useRoomListReady';
import { useConnectionLabel } from '../hooks/useConnectionStatus';
import { ConversationList } from '../conversations/ConversationList';
import { RoomActionsSheet } from '../conversations/RoomActionsSheet';
import { TabHeaderActions } from '../conversations/TabHeaderMarks';
import { NotesRow } from './NotesRow';
import * as css from '../conversations/conversations.css';

const FAVORITE_TAG = 'm.favourite';

/**
 * The Direct tab: every direct message, whatever space Rooms shows, newest activity first, with
 * the same rows and long-press sheet as Rooms. Notes, the conversation with oneself,
 * is first. The FAB starts a new message.
 */
export function PhoneDirect() {
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const connection = useConnectionLabel();
  const rooms = useAtomValue(allRoomsAtom);
  const directs = useAtomValue(mDirectAtom);
  const notesRoomId = useAtomValue(notesRoomIdAtom);
  useRoomListRevision();
  const ready = useRoomListReady();
  const [actionsRoom, setActionsRoom] = useState<string>();
  const closeActions = useCallback(() => setActionsRoom(undefined), []);
  const newMessage = useCallback(() => navigate(getDirectCreatePath()), [navigate]);

  useShellFab({ icon: Icons.SquarePen, label: t('Phone.new.message'), onClick: newMessage });

  // Sorted on every render: the list revision re-renders it when activity changes.
  const roomIds = directRoomIds(
    rooms.filter((id) => id !== notesRoomId),
    directs,
    (id) => mx.getRoom(id)?.getLastActiveTimestamp() ?? 0
  );
  const items = sectionConversations(
    roomIds,
    (id) => mx.getRoom(id)?.tags[FAVORITE_TAG] !== undefined
  );

  const openRoom = useCallback(
    (roomId: string) => navigate(getDirectRoomPath(getCanonicalAliasOrRoomId(mx, roomId))),
    [mx, navigate]
  );

  return (
    <div className={css.screen}>
      <LargeHeader
        title={t('Phone.tabs.direct')}
        status={connection}
        trailing={<TabHeaderActions />}
        search={{
          placeholder: t('Phone.conversations.search'),
          onOpen: () => navigate(getHomeSearchPath()),
        }}
      />
      <ConversationList
        items={items}
        ready={ready}
        lead={<NotesRow />}
        empty={
          <EmptyState
            icon={Icons.MessageCircle}
            title={t('Phone.direct.empty_title')}
            text={t('Phone.direct.empty_text')}
            action={{ label: t('Phone.new.message'), onClick: newMessage }}
          />
        }
        onOpen={openRoom}
        onLongPress={setActionsRoom}
      />
      <RoomActionsSheet roomId={actionsRoom} onClose={closeActions} />
    </div>
  );
}
