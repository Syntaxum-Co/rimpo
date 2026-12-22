import React, { useCallback, useEffect, useState } from 'react';
import classNames from 'classnames';
import { useAtomValue } from 'jotai';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useSelectedSpace } from '../../../../hooks/router/useSelectedSpace';
import { mDirectAtom } from '../../../../state/mDirectList';
import { roomToUnreadAtom } from '../../../../state/room/roomToUnread';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import { mentionedRooms } from '../../../../features/activity';
import { roomToParentsAtom } from '../../../../state/room/roomToParents';
import { getCanonicalAliasOrRoomId } from '../../../../utils/matrix';
import { getOrphanParents } from '../../../../utils/room';
import { factoryRoomIdByActivity } from '../../../../utils/sort';
import { JoinAddress } from '../../../../components/join-address-prompt';
import {
  encodeSearchParamValueArray,
  getDirectCreatePath,
  getDirectRoomPath,
  getExplorePath,
  getHomeCreatePath,
  getHomePath,
  getHomeRoomPath,
  getHomeSearchPath,
  getInboxFilterPath,
  getSpaceLobbyPath,
  getSpaceRoomPath,
  getSpacesPath,
  withSearchParam,
} from '../../../pathUtils';
import { _RoomSearchParams } from '../../../paths';
import { EmptyAction, EmptyState, LargeHeader } from '../chrome';
import { usePhoneEntry } from '../state';
import { useShellFab } from '../shellFab';
import { entryKey, SpaceEntry } from '../data/spaces';
import {
  CONVERSATION_FILTERS,
  ConversationFilter,
  filterConversations,
  isRoomUnread,
  sectionConversations,
  unreadChipBadge,
} from '../data/conversations';
import { useSpaceEntries, useSpaceGraph } from '../hooks/useSpaceGraph';
import { useRoomListRevision } from '../hooks/usePreview';
import { useRoomListReady } from '../hooks/useRoomListReady';
import { ConversationList } from './ConversationList';
import { SpaceSwitcherSheet, useEntryName } from './SpaceSwitcherSheet';
import { TabHeaderActions, WorkspaceMark } from './TabHeaderMarks';
import { NewConversationAction, NewConversationSheet } from './NewConversationSheet';
import { RoomActionsSheet } from './RoomActionsSheet';
import { JoinRoomSheet } from './JoinRoomSheet';
import { VerifyBanner } from '../verify/VerifyBanner';
import { useConnectionLabel } from '../hooks/useConnectionStatus';
import * as css from './conversations.css';

const FAVORITE_TAG = 'm.favourite';

/**
 * `/:space/` is the room screens' back target in a space. On the phone it chooses that entry
 * and hands over to `/home/`, the single Conversations root.
 */
const useRouteEntry = (setEntry: (entry: SpaceEntry) => void) => {
  const navigate = useNavigate();
  const graph = useSpaceGraph();
  const roomToParents = useAtomValue(roomToParentsAtom);
  const spaceId = useSelectedSpace();

  useEffect(() => {
    if (!spaceId) return;
    const top = graph.topLevelSpaces.includes(spaceId)
      ? spaceId
      : getOrphanParents(roomToParents, spaceId)[0] ?? spaceId;
    setEntry({ kind: 'space', spaceId: top });
    navigate(getHomePath(), { replace: true });
  }, [spaceId, graph, roomToParents, setEntry, navigate]);
};

type EmptyActions = {
  startChat: EmptyAction;
  joinRoom: EmptyAction;
  showAll: EmptyAction;
};

/** Each chip's empty list, with copy and a way forward written for it. */
function ConversationsEmpty({
  filter,
  actions,
}: {
  filter: ConversationFilter;
  actions: EmptyActions;
}) {
  const { t } = useTranslation();
  if (filter === 'unread') {
    return (
      <EmptyState
        icon={Icons.CheckTwice}
        title={t('Phone.conversations.empty_unread')}
        text={t('Phone.conversations.empty_unread_text')}
        secondary={actions.showAll}
      />
    );
  }
  return (
    <EmptyState
      icon={Icons.MessageCircle}
      title={t('Phone.conversations.empty_all')}
      text={t('Phone.conversations.empty_all_text')}
      action={actions.startChat}
      secondary={actions.joinRoom}
    />
  );
}

/** The Conversations tab: the chosen space's rooms, newest activity first. */
export function Conversations() {
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const connection = useConnectionLabel();
  const [entry, setEntry] = usePhoneEntry();
  const { roomsFor } = useSpaceEntries();
  const directs = useAtomValue(mDirectAtom);
  const unread = useAtomValue(roomToUnreadAtom);
  const allRooms = useAtomValue(allRoomsAtom);
  useRoomListRevision();
  const ready = useRoomListReady();
  const [filter, setFilter] = useState<ConversationFilter>('all');
  const [sheet, setSheet] = useState<'switcher' | 'new' | 'join'>();
  const [actionsRoom, setActionsRoom] = useState<string>();
  const entryName = useEntryName(entry);

  useRouteEntry(setEntry);
  useShellFab({
    icon: Icons.SquarePen,
    label: t('Phone.new.title'),
    onClick: () => setSheet('new'),
  });

  // Sorted on every render: the list revision re-renders it when activity changes.
  const entryRooms = roomsFor(entry).sort(factoryRoomIdByActivity(mx));
  const roomIds = filterConversations(entryRooms, filter, (id) => isRoomUnread(unread, id));
  const items = sectionConversations(
    roomIds,
    (id) => mx.getRoom(id)?.tags[FAVORITE_TAG] !== undefined
  );
  const unreadBadge = unreadChipBadge(entryRooms, unread);

  // Every room, as the Activity screen this opens lists them.
  const mentioned = mentionedRooms(allRooms, unread).length;

  const closeSheet = useCallback(() => setSheet(undefined), []);
  const closeActions = useCallback(() => setActionsRoom(undefined), []);

  // Screens opened from a sheet replace the sheet's back entry, so back skips it.
  const openFromSheet = (path: string) => {
    setSheet(undefined);
    navigate(path, { replace: true });
  };

  const handleNew = (action: NewConversationAction) => {
    if (action === 'message') openFromSheet(getDirectCreatePath());
    if (action === 'room') openFromSheet(getHomeCreatePath());
    if (action === 'explore') openFromSheet(getExplorePath());
    if (action === 'space') openFromSheet(getSpacesPath());
    // One sheet hands over to the other; both back entries unwind together later.
    if (action === 'join') setSheet('join');
  };

  const handleJoin = ({ roomIdOrAlias, viaServers, eventId }: JoinAddress) => {
    // Same route as Cinny's "Join with address": the room screen resolves and joins it.
    const path = getHomeRoomPath(roomIdOrAlias, eventId);
    openFromSheet(
      viaServers
        ? withSearchParam<_RoomSearchParams>(path, {
            viaServers: encodeSearchParamValueArray(viaServers),
          })
        : path
    );
  };

  const emptyActions: EmptyActions = {
    startChat: { label: t('Phone.conversations.start_chat'), onClick: () => setSheet('new') },
    joinRoom: { label: t('Phone.new.join'), onClick: () => setSheet('join') },
    showAll: { label: t('Phone.conversations.show_all'), onClick: () => setFilter('all') },
  };

  const openRoom = useCallback(
    (roomId: string) => {
      const roomIdOrAlias = getCanonicalAliasOrRoomId(mx, roomId);
      if (directs.has(roomId)) {
        navigate(getDirectRoomPath(roomIdOrAlias));
      } else if (entry.kind === 'space') {
        navigate(getSpaceRoomPath(getCanonicalAliasOrRoomId(mx, entry.spaceId), roomIdOrAlias));
      } else {
        navigate(getHomeRoomPath(roomIdOrAlias));
      }
    },
    [mx, navigate, directs, entry]
  );

  return (
    <div className={css.screen}>
      <LargeHeader
        title={entryName}
        status={connection}
        subtitleLabel={t('Phone.conversations.switch_space', { name: entryName })}
        onSubtitle={() => setSheet('switcher')}
        leading={<WorkspaceMark entry={entry} />}
        trailing={<TabHeaderActions />}
        search={{
          placeholder: t('Phone.conversations.search'),
          onOpen: () => navigate(getHomeSearchPath()),
        }}
      />
      <VerifyBanner />
      <div className={css.chips} role="group" aria-label={t('Phone.conversations.filters')}>
        {CONVERSATION_FILTERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className={css.chip}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {t(label)}
            {key === 'unread' && unreadBadge.count > 0 && (
              <span
                data-count
                className={classNames(css.chipCount, unreadBadge.mention && css.chipCountMention)}
              >
                {unreadBadge.count > 99 ? '99+' : unreadBadge.count}
              </span>
            )}
          </button>
        ))}
        <button
          type="button"
          className={classNames(css.chip, css.chipLink)}
          onClick={() => navigate(getInboxFilterPath('mentions'))}
        >
          <Icon size="100" src={Icons.Mention} aria-hidden />
          {t('Phone.activity.filter_mentions')}
          {mentioned > 0 && (
            <span data-count className={classNames(css.chipCount, css.chipCountMention)}>
              {mentioned > 99 ? '99+' : mentioned}
            </span>
          )}
        </button>
      </div>
      <ConversationList
        // A new entry or filter starts at the top.
        key={`${entryKey(entry)}/${filter}`}
        items={items}
        ready={ready}
        empty={<ConversationsEmpty filter={filter} actions={emptyActions} />}
        onOpen={openRoom}
        onLongPress={setActionsRoom}
      />
      <SpaceSwitcherSheet
        open={sheet === 'switcher'}
        onClose={closeSheet}
        current={entry}
        onSelect={(next) => {
          setEntry(next);
          setSheet(undefined);
        }}
        onJoinOrCreate={() => openFromSheet(getSpacesPath())}
        onManage={(spaceId) =>
          openFromSheet(getSpaceLobbyPath(getCanonicalAliasOrRoomId(mx, spaceId)))
        }
      />
      <NewConversationSheet open={sheet === 'new'} onClose={closeSheet} onChoose={handleNew} />
      <JoinRoomSheet open={sheet === 'join'} onClose={closeSheet} onJoin={handleJoin} />
      <RoomActionsSheet roomId={actionsRoom} onClose={closeActions} />
    </div>
  );
}
