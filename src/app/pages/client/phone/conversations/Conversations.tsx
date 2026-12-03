import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useMatch, useNavigate } from 'react-router-dom';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Icons } from '../../../../icons';
import { workspaceNavTheme } from '../../../../../colors.css';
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
import { LargeHeader, useRipple } from '../chrome';
import { usePhoneEntry } from '../state';
import { useShellFab } from '../shellFab';
import { entryKey, SpaceEntry } from '../data/spaces';
import {
  CONVERSATION_FILTERS,
  ConversationFilter,
  ConversationItem,
  filterConversations,
  formatConversationTime,
  isRoomMentioned,
  isRoomUnread,
  sectionConversations,
  unreadChipBadge,
  unreadCountOf,
} from '../data/conversations';
import { PreviewLabels } from '../data/preview';
import { useSpaceEntries, useSpaceGraph } from '../hooks/useSpaceGraph';
import { roomPreview, useRoomListRevision } from '../hooks/usePreview';
import { ConversationRow } from './ConversationRow';
import { PhoneAvatar, SpaceSwitcherSheet, useEntryName } from './SpaceSwitcherSheet';
import { NewConversationAction, NewConversationSheet } from './NewConversationSheet';
import { RoomActionsSheet } from './RoomActionsSheet';
import { JoinRoomSheet } from './JoinRoomSheet';
import { VerifyBanner } from '../verify/VerifyBanner';
import * as css from './conversations.css';

const ROW_HEIGHT = 72;
const SECTION_HEIGHT = 34;
const FAVORITE_TAG = 'm.favourite';

const EMPTY_TEXT: Record<ConversationFilter, string> = {
  all: 'Phone.conversations.empty_all',
  unread: 'Phone.conversations.empty_unread',
  people: 'Phone.conversations.empty_people',
  rooms: 'Phone.conversations.empty_rooms',
};

const SECTION_LABEL = {
  pinned: 'Phone.conversations.section_pinned',
  recent: 'Phone.conversations.section_recent',
};

/** The preview words in the device language. */
const usePreviewLabels = (): PreviewLabels => {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      encrypted: t('Phone.preview.encrypted'),
      you: t('Phone.preview.you'),
      image: t('Phone.preview.image'),
      video: t('Phone.preview.video'),
      audio: t('Phone.preview.audio'),
      file: t('Phone.preview.file'),
    }),
    [t]
  );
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
  const { t } = useTranslation();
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
      aria-label={t('Phone.conversations.profile')}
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

/** The current entry's 36 dp petrol tile: the space picture or initial, else an icon. */
function WorkspaceMark({ entry }: { entry: SpaceEntry }) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const name = useEntryName(entry);
  const room = entry.kind === 'space' ? mx.getRoom(entry.spaceId) : null;
  const src = room ? getRoomAvatarUrl(mx, room, 96, authenticated) : undefined;
  let mark: React.ReactNode = nameInitials(name).slice(0, 1);
  if (src) mark = <img className={css.workspaceMarkImage} src={src} alt="" />;
  else if (entry.kind !== 'space') {
    mark = <Icon src={entry.kind === 'direct' ? Icons.User : Icons.Hash} size="200" />;
  }
  return (
    // The workspace navigation's theme: mint on petrol in light and dark alike.
    <span className={classNames(workspaceNavTheme, css.workspaceMark)} aria-hidden>
      {mark}
    </span>
  );
}

type ConversationListProps = {
  items: ConversationItem[];
  filter: ConversationFilter;
  agentIds: readonly string[];
  onOpen: (roomId: string) => void;
  onLongPress: (roomId: string) => void;
  onJoin: () => void;
};

/**
 * The virtualized rows, like Cinny's room lists: only the rows on screen (plus overscan) get
 * their preview, time and avatar computed on each list revision.
 */
function ConversationList({
  items,
  filter,
  agentIds,
  onOpen,
  onLongPress,
  onJoin,
}: ConversationListProps) {
  const mx = useMatrixClient();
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
      {items.length === 0 && (
        <div className={css.empty}>
          <span>{t(EMPTY_TEXT[filter])}</span>
          {filter === 'all' && (
            <button type="button" className={css.textButton} onClick={onJoin}>
              {t('Phone.new.join')}
            </button>
          )}
        </div>
      )}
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

/** The Conversations tab: the chosen space's rooms, newest activity first. */
export function Conversations() {
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { agents } = useClientConfig();
  const [entry, setEntry] = usePhoneEntry();
  const { roomsFor } = useSpaceEntries();
  const directs = useAtomValue(mDirectAtom);
  const unread = useAtomValue(roomToUnreadAtom);
  useRoomListRevision();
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

  const agentIds = useMemo(
    () =>
      (Array.isArray(agents) ? agents : [])
        .map((agent) => agent?.matrixUserId)
        .filter((id): id is string => typeof id === 'string'),
    [agents]
  );

  // Sorted on every render: the list revision re-renders it when activity changes.
  const entryRooms = roomsFor(entry).sort(factoryRoomIdByActivity(mx));
  const roomIds = filterConversations(entryRooms, filter, {
    isDirect: (id) => directs.has(id),
    isUnread: (id) => isRoomUnread(unread, id),
  });
  const items = sectionConversations(
    roomIds,
    (id) => mx.getRoom(id)?.tags[FAVORITE_TAG] !== undefined
  );
  const unreadBadge = unreadChipBadge(entryRooms, unread);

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
      <LargeHeader
        title={t('Phone.conversations.title')}
        subtitle={entryName}
        subtitleLabel={t('Phone.conversations.switch_space', { name: entryName })}
        onSubtitle={() => setSheet('switcher')}
        leading={<WorkspaceMark entry={entry} />}
        trailing={<OwnAvatar />}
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
      </div>
      <ConversationList
        // A new entry or filter starts at the top.
        key={`${entryKey(entry)}/${filter}`}
        items={items}
        filter={filter}
        agentIds={agentIds}
        onOpen={openRoom}
        onLongPress={setActionsRoom}
        onJoin={openJoin}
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
      />
      <NewConversationSheet open={sheet === 'new'} onClose={closeSheet} onChoose={handleNew} />
      <JoinRoomSheet open={sheet === 'join'} onClose={closeSheet} onJoin={handleJoin} />
      <RoomActionsSheet roomId={actionsRoom} onClose={closeActions} />
    </div>
  );
}
