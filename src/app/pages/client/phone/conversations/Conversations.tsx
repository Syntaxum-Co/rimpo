import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from 'folds';
import { useAtomValue } from 'jotai';
import { useMatch, useNavigate } from 'react-router-dom';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useClientConfig } from '../../../../hooks/useClientConfig';
import { useUserProfile } from '../../../../hooks/useUserProfile';
import { useSelectedSpace } from '../../../../hooks/router/useSelectedSpace';
import {
  getRoomNotificationMode,
  RoomNotificationMode,
  useRoomsNotificationPreferencesContext,
} from '../../../../hooks/useRoomsNotificationPreferences';
import { mDirectAtom } from '../../../../state/mDirectList';
import { roomToUnreadAtom } from '../../../../state/room/roomToUnread';
import { roomToParentsAtom } from '../../../../state/room/roomToParents';
import { getCanonicalAliasOrRoomId, mxcUrlToHttp } from '../../../../utils/matrix';
import { getDirectRoomAvatarUrl, getOrphanParents, getRoomAvatarUrl } from '../../../../utils/room';
import { nameInitials } from '../../../../utils/common';
import { factoryRoomIdByActivity } from '../../../../utils/sort';
import { UserAvatar } from '../../../../components/user-avatar';
import { JoinAddress } from '../../../../components/join-address-prompt';
import { VirtualTile } from '../../../../components/virtualizer';
import {
  encodeSearchParamValueArray,
  getDirectCreatePath,
  getDirectRoomPath,
  getHomeCreatePath,
  getHomePath,
  getHomeRoomPath,
  getHomeSearchPath,
  getSettingsPath,
  getSpaceRoomPath,
  getSpacesPath,
  withSearchParam,
} from '../../../pathUtils';
import { _RoomSearchParams, DIRECT_PATH } from '../../../paths';
import { Fab, TopAppBar, TopAppBarAction, useRipple } from '../chrome';
import { usePhoneEntry } from '../state';
import { entryKey, SpaceEntry } from '../data/spaces';
import {
  CONVERSATION_FILTERS,
  ConversationFilter,
  filterConversations,
  formatConversationTime,
  isRoomUnread,
  unreadCountOf,
} from '../data/conversations';
import { useSpaceEntries, useSpaceGraph } from '../hooks/useSpaceGraph';
import { roomPreview, useRoomListRevision } from '../hooks/usePreview';
import { ConversationRow } from './ConversationRow';
import { EntryAvatar, PhoneAvatar, SpaceSwitcherSheet, useEntryName } from './SpaceSwitcherSheet';
import { NewConversationAction, NewConversationSheet } from './NewConversationSheet';
import { RoomActionsSheet } from './RoomActionsSheet';
import { JoinRoomSheet } from './JoinRoomSheet';
import { VerifyBanner } from '../verify/VerifyBanner';
import * as css from './conversations.css';

const ROW_HEIGHT = 72;

const EMPTY_TEXT: Record<ConversationFilter, string> = {
  all: 'No conversations here yet.',
  unread: 'You’re all caught up.',
  people: 'No direct messages here.',
  rooms: 'No rooms here.',
};

/**
 * `/direct/` and `/:space/` are the room screens' back targets. On the phone they choose that
 * entry and hand over to `/home/`, the single Conversations root.
 */
const useRouteEntry = (setEntry: (entry: SpaceEntry) => void) => {
  const navigate = useNavigate();
  const graph = useSpaceGraph();
  const roomToParents = useAtomValue(roomToParentsAtom);
  const directRoot = useMatch({ path: DIRECT_PATH, caseSensitive: true, end: true });
  const spaceId = useSelectedSpace();

  useEffect(() => {
    if (!directRoot && !spaceId) return;
    if (directRoot) {
      setEntry({ kind: 'direct' });
    } else if (spaceId) {
      const top = graph.topLevelSpaces.includes(spaceId)
        ? spaceId
        : getOrphanParents(roomToParents, spaceId)[0] ?? spaceId;
      setEntry({ kind: 'space', spaceId: top });
    }
    navigate(getHomePath(), { replace: true });
  }, [directRoot, spaceId, graph, roomToParents, setEntry, navigate]);
};

function OwnAvatar() {
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const authenticated = useMediaAuthentication();
  const userId = mx.getSafeUserId();
  const profile = useUserProfile(userId);
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  const src = profile.avatarUrl
    ? mxcUrlToHttp(mx, profile.avatarUrl, authenticated, 96, 96, 'crop') ?? undefined
    : undefined;
  return (
    <button
      ref={ref}
      type="button"
      className={css.ownAvatarButton}
      aria-label="Profile and settings"
      onPointerDown={onPointerDown}
      onClick={() => navigate(getSettingsPath())}
    >
      <PhoneAvatar size={32} shape="circle">
        <UserAvatar
          userId={userId}
          src={src}
          renderFallback={() => nameInitials(profile.displayName ?? userId.slice(1))}
        />
      </PhoneAvatar>
    </button>
  );
}

function SwitcherButton({ entry, onClick }: { entry: SpaceEntry; onClick: () => void }) {
  const name = useEntryName(entry);
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  return (
    <button
      ref={ref}
      type="button"
      className={css.switcherButton}
      aria-haspopup="dialog"
      aria-label={`${name}, switch space`}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      <EntryAvatar entry={entry} />
      <span className={css.switcherName}>{name}</span>
      <Icon className={css.switcherChevron} src={Icons.ChevronDown} size="200" />
    </button>
  );
}

type ConversationListProps = {
  roomIds: string[];
  filter: ConversationFilter;
  agentIds: ReadonlySet<string | undefined>;
  onScrolled: (scrolled: boolean) => void;
  onOpen: (roomId: string) => void;
  onLongPress: (roomId: string) => void;
  onJoin: () => void;
};

/**
 * The virtualized rows, like Cinny's room lists: only the rows on screen (plus overscan) get
 * their preview, time and avatar computed on each list revision.
 */
function ConversationList({
  roomIds,
  filter,
  agentIds,
  onScrolled,
  onOpen,
  onLongPress,
  onJoin,
}: ConversationListProps) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const directs = useAtomValue(mDirectAtom);
  const unread = useAtomValue(roomToUnreadAtom);
  const preferences = useRoomsNotificationPreferencesContext();
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: roomIds.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  });
  const ownUserId = mx.getSafeUserId();
  const now = Date.now();

  return (
    <div
      ref={scrollRef}
      className={css.list}
      onScroll={(event) => onScrolled(event.currentTarget.scrollTop > 0)}
    >
      {roomIds.length === 0 && (
        <div className={css.empty}>
          <span>{EMPTY_TEXT[filter]}</span>
          {filter === 'all' && (
            <button type="button" className={css.textButton} onClick={onJoin}>
              Join a room
            </button>
          )}
        </div>
      )}
      <div className={css.virtualList} style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((item) => {
          const roomId = roomIds[item.index];
          const room = mx.getRoom(roomId);
          if (!room) return null;
          const isDirect = directs.has(roomId);
          const dmUser = isDirect ? room.guessDMUserId() : undefined;
          const preview = roomPreview(room, ownUserId, isDirect);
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
                preview={preview.text}
                time={
                  preview.timestamp !== undefined
                    ? formatConversationTime(preview.timestamp, now)
                    : undefined
                }
                dateTime={
                  preview.timestamp !== undefined
                    ? new Date(preview.timestamp).toISOString()
                    : undefined
                }
                unreadCount={unreadCountOf(unread, roomId)}
                muted={getRoomNotificationMode(preferences, roomId) === RoomNotificationMode.Mute}
                agent={!!dmUser && agentIds.has(dmUser)}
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

/** The Conversations tab: the chosen space's rooms, newest activity first. */
export function Conversations() {
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const { agents } = useClientConfig();
  const [entry, setEntry] = usePhoneEntry();
  const { roomsFor } = useSpaceEntries();
  const directs = useAtomValue(mDirectAtom);
  const unread = useAtomValue(roomToUnreadAtom);
  useRoomListRevision();
  const [filter, setFilter] = useState<ConversationFilter>('all');
  const [sheet, setSheet] = useState<'switcher' | 'new' | 'join'>();
  const [actionsRoom, setActionsRoom] = useState<string>();
  const [scrolled, setScrolled] = useState(false);

  useRouteEntry(setEntry);

  const agentIds = useMemo(
    () => new Set((Array.isArray(agents) ? agents : []).map((agent) => agent?.matrixUserId)),
    [agents]
  );

  // Sorted on every render: the list revision re-renders it when activity changes.
  const roomIds = filterConversations(roomsFor(entry).sort(factoryRoomIdByActivity(mx)), filter, {
    isDirect: (id) => directs.has(id),
    isUnread: (id) => isRoomUnread(unread, id),
  });

  const closeSheet = useCallback(() => setSheet(undefined), []);
  const closeActions = useCallback(() => setActionsRoom(undefined), []);
  const openJoin = useCallback(() => setSheet('join'), []);

  // Screens opened from a sheet replace the sheet's back entry, so back skips it.
  const openFromSheet = (path: string) => {
    setSheet(undefined);
    navigate(path, { replace: true });
  };

  const handleNew = (action: NewConversationAction) => {
    if (action === 'message') openFromSheet(getDirectCreatePath());
    if (action === 'room') openFromSheet(getHomeCreatePath());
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
      <TopAppBar
        elevated={scrolled}
        title={<SwitcherButton entry={entry} onClick={() => setSheet('switcher')} />}
        actions={
          <>
            <TopAppBarAction
              icon={Icons.Search}
              label="Search"
              onClick={() => navigate(getHomeSearchPath())}
            />
            <OwnAvatar />
          </>
        }
      />
      <VerifyBanner />
      <div className={css.chips} role="group" aria-label="Filter conversations">
        {CONVERSATION_FILTERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className={css.chip}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <ConversationList
        // A new entry or filter starts at the top.
        key={`${entryKey(entry)}/${filter}`}
        roomIds={roomIds}
        filter={filter}
        agentIds={agentIds}
        onScrolled={setScrolled}
        onOpen={openRoom}
        onLongPress={setActionsRoom}
        onJoin={openJoin}
      />
      <Fab icon={Icons.SquarePen} label="New conversation" onClick={() => setSheet('new')} />
      <SpaceSwitcherSheet
        open={sheet === 'switcher'}
        onClose={closeSheet}
        current={entry}
        onSelect={(next) => {
          setEntry(next);
          setSheet(undefined);
        }}
        onJoinOrCreate={() => openFromSheet(getSpacesPath())}
      />
      <NewConversationSheet open={sheet === 'new'} onClose={closeSheet} onChoose={handleNew} />
      <JoinRoomSheet open={sheet === 'join'} onClose={closeSheet} onJoin={handleJoin} />
      <RoomActionsSheet roomId={actionsRoom} onClose={closeActions} />
    </div>
  );
}
