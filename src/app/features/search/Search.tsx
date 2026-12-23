import FocusTrap from 'focus-trap-react';
import {
  Avatar,
  Box,
  config,
  Icon,
  IconSrc,
  Input,
  Line,
  MenuItem,
  Modal,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Scroll,
  Text,
  toRem,
} from 'folds';
import React, {
  ChangeEventHandler,
  KeyboardEventHandler,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { isKeyHotkey } from 'is-hotkey';
import { useAtom, useAtomValue } from 'jotai';
import { Room } from 'matrix-js-sdk';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { RiseIn } from '../../styles/Motion.css';
import { Modal500 } from '../../components/Modal500';
import { useSelectedRoom } from '../../hooks/router/useSelectedRoom';
import { useOpenCreateRoomModal } from '../../state/hooks/createRoomModal';
import { useOpenCreateSpaceModal } from '../../state/hooks/createSpaceModal';
import {
  getDirectCreatePath,
  getExplorePath,
  getHomeSearchPath,
  getInboxPath,
  getDayAgendaPath,
  getDayNotePath,
  getDayPath,
  getDayTasksPath,
} from '../../pages/pathUtils';
import { Settings } from '../settings';
import {
  matchesLabel,
  SWITCHER_ACTIONS,
  SwitcherAction,
  switcherGroups,
  SwitcherItem,
  SwitcherSection,
} from './items';
import { Keys } from './Kbd';
import { ShortcutsDialog } from './ShortcutsDialog';
import * as css from './search.css';
import { useDirects, useOrphanSpaces, useRooms, useSpaces } from '../../state/hooks/roomList';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { notesRoomIdAtom } from '../../state/notesRoom';
import { mDirectAtom } from '../../state/mDirectList';
import { allRoomsAtom } from '../../state/room-list/roomList';
import {
  SearchItemStrGetter,
  useAsyncSearch,
  UseAsyncSearchOptions,
} from '../../hooks/useAsyncSearch';
import { useAllJoinedRoomsSet, useGetRoom } from '../../hooks/useGetRoom';
import { DirectAvatar } from '../../components/user-avatar';
import { RoomAvatar, RoomIcon } from '../../components/room-avatar';
import { getAllParents, getRoomAvatarUrl, guessPerfectParent } from '../../utils/room';
import { highlightText, makeHighlightRegex } from '../../plugins/react-custom-html-parser';
import { factoryRoomIdByActivity } from '../../utils/sort';
import { nameInitials } from '../../utils/common';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { useListFocusIndex } from '../../hooks/useListFocusIndex';
import { getMxIdLocalPart, getMxIdServer, guessDmRoomUserId } from '../../utils/matrix';
import { roomToParentsAtom } from '../../state/room/roomToParents';
import { roomToUnreadAtom } from '../../state/room/roomToUnread';
import { UnreadBadge, UnreadBadgeCenter } from '../../components/unread-badge';
import { searchModalAtom } from '../../state/searchModal';
import { useKeyDown } from '../../hooks/useKeyDown';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';

enum SearchRoomType {
  Rooms = '#',
  Spaces = '*',
  Directs = '@',
}

const getSearchPrefixToRoomType = (prefix: string): SearchRoomType | undefined => {
  if (prefix === '#') return SearchRoomType.Rooms;
  if (prefix === '*') return SearchRoomType.Spaces;
  if (prefix === '@') return SearchRoomType.Directs;
  return undefined;
};

/** The conversations offered before anything is typed. */
const RECENT_COUNT = 7;

const useTopActiveRooms = (
  searchRoomType: SearchRoomType | undefined,
  rooms: string[],
  directs: string[],
  spaces: string[],
  openRoom?: string
) => {
  const mx = useMatrixClient();

  return useMemo(() => {
    if (searchRoomType === SearchRoomType.Spaces) {
      return spaces;
    }
    if (searchRoomType === SearchRoomType.Directs) {
      return [...directs].sort(factoryRoomIdByActivity(mx)).slice(0, 20);
    }
    if (searchRoomType === SearchRoomType.Rooms) {
      return [...rooms].sort(factoryRoomIdByActivity(mx)).slice(0, 20);
    }
    return [...rooms, ...directs]
      .filter((roomId) => roomId !== openRoom)
      .sort(factoryRoomIdByActivity(mx))
      .slice(0, RECENT_COUNT);
  }, [mx, rooms, directs, spaces, searchRoomType, openRoom]);
};

const getDmUserId = (
  roomId: string,
  getRoom: (roomId: string) => Room | undefined,
  myUserId: string
): string | undefined => {
  const room = getRoom(roomId);
  const targetUserId = room && guessDmRoomUserId(room, myUserId);
  return targetUserId;
};

const useSearchTargetRooms = (
  searchRoomType: SearchRoomType | undefined,
  rooms: string[],
  directs: string[],
  spaces: string[]
) =>
  useMemo(() => {
    if (searchRoomType === undefined) {
      return [...rooms, ...directs, ...spaces];
    }
    if (searchRoomType === SearchRoomType.Rooms) return rooms;
    if (searchRoomType === SearchRoomType.Spaces) return spaces;
    if (searchRoomType === SearchRoomType.Directs) return directs;

    return [];
  }, [rooms, spaces, directs, searchRoomType]);

const SEARCH_OPTIONS: UseAsyncSearchOptions = {
  matchOptions: {
    contain: true,
  },
  normalizeOptions: {
    ignoreWhitespace: false,
  },
};

/** Things the switcher opens in its own place, once it has closed. */
type SwitcherDialog = 'settings' | 'shortcuts';

const ACTION_ICONS: Record<SwitcherAction, IconSrc> = {
  message: Icons.SquarePen,
  room: Icons.Hash,
  space: Icons.Space,
  note: Icons.Notes,
  day: Icons.Day,
  tasks: Icons.Tasks,
  agenda: Icons.Calendar,
  activity: Icons.Bell,
  explore: Icons.Explore,
  messages: Icons.Search,
  settings: Icons.Setting,
  shortcuts: Icons.Keyboard,
};

const SECTION_LABELS: Record<SwitcherSection, string> = {
  recent: 'Pages.switcher.recent',
  direct: 'Pages.switcher.direct',
  rooms: 'Pages.switcher.rooms',
  spaces: 'Pages.switcher.spaces',
  actions: 'Pages.switcher.actions',
};

type SearchProps = {
  requestClose: () => void;
  onDialog: (dialog: SwitcherDialog) => void;
};
export function Search({ requestClose, onDialog }: SearchProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const openRoom = useSelectedRoom();
  const openCreateRoom = useOpenCreateRoomModal();
  const openCreateSpace = useOpenCreateSpaceModal();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { navigateRoom, navigateSpace } = useRoomNavigate();
  const roomToUnread = useAtomValue(roomToUnreadAtom);

  const [searchRoomType, setSearchRoomType] = useState<SearchRoomType>();

  const allRoomsSet = useAllJoinedRoomsSet();
  const getRoom = useGetRoom(allRoomsSet);

  const roomToParents = useAtomValue(roomToParentsAtom);
  const orphanSpaces = useOrphanSpaces(mx, allRoomsAtom, roomToParents);
  const mDirects = useAtomValue(mDirectAtom);
  const notesRoomId = useAtomValue(notesRoomIdAtom);
  const rooms = useRooms(mx, allRoomsAtom, mDirects);
  const spaces = useSpaces(mx, allRoomsAtom);
  const directs = useDirects(mx, allRoomsAtom, mDirects);

  const topActiveRooms = useTopActiveRooms(searchRoomType, rooms, directs, spaces, openRoom);
  const targetRooms = useSearchTargetRooms(searchRoomType, rooms, directs, spaces);

  const getTargetStr: SearchItemStrGetter<string> = useCallback(
    (roomId: string) => {
      const roomName = getRoom(roomId)?.name ?? roomId;
      if (mDirects.has(roomId) && roomId !== notesRoomId) {
        const targetUserId = getDmUserId(roomId, getRoom, mx.getSafeUserId());
        const targetUsername = targetUserId && getMxIdLocalPart(targetUserId);
        if (targetUsername) return [roomName, targetUsername];
      }
      return roomName;
    },
    [getRoom, mDirects, notesRoomId, mx]
  );

  const [result, search, resetSearch] = useAsyncSearch(targetRooms, getTargetStr, SEARCH_OPTIONS);
  const [query, setQuery] = useState('');
  const groups = switcherGroups({
    results: query && result ? result.items : undefined,
    recent: topActiveRooms,
    // A prefix asks for one kind of room, so it leaves the actions out.
    actions: searchRoomType
      ? []
      : SWITCHER_ACTIONS.filter(({ label }) => !query || matchesLabel(t(label), query)).map(
          ({ key }) => key
        ),
    kindOf: (roomId) => {
      if (mDirects.has(roomId)) return 'direct';
      return getRoom(roomId)?.isSpaceRoom() ? 'spaces' : 'rooms';
    },
  });
  const items = groups.flatMap((group) => group.items);
  const listFocus = useListFocusIndex(items.length, 0);

  const queryHighlighRegex = result?.query
    ? makeHighlightRegex(result.query.split(' '))
    : undefined;

  const openRoomId = (roomId: string, isSpace: boolean) => {
    if (isSpace) navigateSpace(roomId);
    else navigateRoom(roomId);
    requestClose();
  };

  const runAction = (action: SwitcherAction) => {
    requestClose();
    if (action === 'message') navigate(getDirectCreatePath());
    if (action === 'room') openCreateRoom();
    if (action === 'space') openCreateSpace();
    if (action === 'note') navigate(getDayNotePath('new'));
    if (action === 'day') navigate(getDayPath());
    if (action === 'tasks') navigate(getDayTasksPath());
    if (action === 'agenda') navigate(getDayAgendaPath());
    if (action === 'activity') navigate(getInboxPath());
    if (action === 'explore') navigate(getExplorePath());
    if (action === 'messages') navigate(getHomeSearchPath());
    if (action === 'settings' || action === 'shortcuts') onDialog(action);
  };

  const openItem = (item: SwitcherItem) => {
    if (item.kind === 'action') runAction(item.action);
    else openRoomId(item.roomId, spaces.includes(item.roomId));
  };

  const handleInputChange: ChangeEventHandler<HTMLInputElement> = (evt) => {
    listFocus.reset();

    const target = evt.currentTarget;
    let value = target.value.trim();
    const prefix = value.match(/^[#@*]/)?.[0];
    const searchType = typeof prefix === 'string' && getSearchPrefixToRoomType(prefix);
    if (searchType) {
      value = value.slice(1);
      setSearchRoomType(searchType);
    } else {
      setSearchRoomType(undefined);
    }

    setQuery(value);
    if (value === '') {
      resetSearch();
      return;
    }
    search(value);
  };

  const handleInputKeyDown: KeyboardEventHandler<HTMLInputElement> = (evt) => {
    const item = items[listFocus.index];
    if (isKeyHotkey('enter', evt) && item) {
      evt.preventDefault();
      openItem(item);
      return;
    }
    if (isKeyHotkey('arrowdown', evt)) {
      evt.preventDefault();
      listFocus.next();
      return;
    }
    if (isKeyHotkey('arrowup', evt)) {
      evt.preventDefault();
      listFocus.previous();
    }
  };

  useEffect(() => {
    const scrollView = scrollRef.current;
    const focusedItem = scrollView?.querySelector(`[data-focus-index="${listFocus.index}"]`);

    if (focusedItem && scrollView) {
      focusedItem.scrollIntoView({
        block: 'nearest',
      });
    }
  }, [listFocus.index]);

  const ownServer = getMxIdServer(mx.getSafeUserId());

  const renderAction = (action: SwitcherAction, index: number) => (
    <MenuItem
      key={action}
      as="button"
      className={css.Row}
      role="option"
      id={`switcher-${index}`}
      data-focus-index={index}
      onClick={() => runAction(action)}
      variant="Surface"
      aria-selected={listFocus.index === index}
      radii="300"
      before={
        <span className={css.ActionIcon}>
          <Icon size="100" src={ACTION_ICONS[action]} />
        </span>
      }
      after={action === 'shortcuts' ? <Keys hotkey="mod+/" /> : undefined}
    >
      <Box grow="Yes">
        <Text size="T300" truncate>
          {t(SWITCHER_ACTIONS.find(({ key }) => key === action)?.label ?? action)}
        </Text>
      </Box>
    </MenuItem>
  );

  const renderRoom = (roomId: string, index: number) => {
    const room = getRoom(roomId);
    if (!room) return null;

    const dm = mDirects.has(roomId);
    const dmUserId =
      dm && roomId !== notesRoomId && getDmUserId(roomId, getRoom, mx.getSafeUserId());
    const dmUsername = dmUserId && getMxIdLocalPart(dmUserId);
    const dmUserServer = dmUserId && getMxIdServer(dmUserId);

    const allParents = getAllParents(roomToParents, roomId);
    const orphanParents = allParents && orphanSpaces.filter((o) => allParents.has(o));
    const perfectOrphanParent = orphanParents && guessPerfectParent(mx, roomId, orphanParents);

    const exactParents = roomToParents.get(roomId);
    const perfectParent = exactParents && guessPerfectParent(mx, roomId, Array.from(exactParents));

    const unread = roomToUnread.get(roomId);

    return (
      <MenuItem
        key={roomId}
        as="button"
        className={css.Row}
        role="option"
        id={`switcher-${index}`}
        data-focus-index={index}
        data-room-id={roomId}
        onClick={() => openRoomId(roomId, room.isSpaceRoom())}
        variant="Surface"
        aria-selected={listFocus.index === index}
        radii="300"
        after={
          <Box gap="100">
            {dmUserServer && dmUserServer !== ownServer && (
              <Text size="T200" priority="300" truncate>
                {dmUserServer}
              </Text>
            )}
            {!dm && perfectOrphanParent && (
              <Text size="T200" priority="300" truncate>
                {getRoom(perfectOrphanParent)?.name ?? perfectOrphanParent}
              </Text>
            )}
            {unread && (
              <UnreadBadgeCenter>
                <UnreadBadge highlight={unread.highlight > 0} count={unread.total} />
              </UnreadBadgeCenter>
            )}
          </Box>
        }
        before={
          <Avatar size="200" radii={dm ? 'Pill' : '300'}>
            {dm && <DirectAvatar room={room} />}
            {!dm && room.isSpaceRoom() && (
              <RoomAvatar
                roomId={room.roomId}
                src={getRoomAvatarUrl(mx, room, 32, useAuthentication)}
                alt={room.name}
                renderFallback={() => (
                  <Text as="span" size="H6">
                    {nameInitials(room.name)}
                  </Text>
                )}
              />
            )}
            {!dm && !room.isSpaceRoom() && (
              <RoomIcon size="100" joinRule={room.getJoinRule()} roomType={room.getType()} />
            )}
          </Avatar>
        }
      >
        <Box grow="Yes" alignItems="Center" gap="100">
          <Text size="T300" truncate>
            {queryHighlighRegex ? highlightText(queryHighlighRegex, [room.name]) : room.name}
          </Text>
          {dmUsername && dmUsername.toLowerCase() !== room.name.toLowerCase() && (
            <Text as="span" size="T200" priority="400" truncate>
              @{queryHighlighRegex ? highlightText(queryHighlighRegex, [dmUsername]) : dmUsername}
            </Text>
          )}
          {!dm && perfectParent && perfectParent !== perfectOrphanParent && (
            <Text size="T200" priority="300" truncate>
              — {getRoom(perfectParent)?.name ?? perfectParent}
            </Text>
          )}
        </Box>
      </MenuItem>
    );
  };

  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            initialFocus: () => inputRef.current,
            returnFocusOnDeactivate: false,
            allowOutsideClick: true,
            clickOutsideDeactivates: true,
            onDeactivate: requestClose,
            escapeDeactivates: (evt) => {
              evt.stopPropagation();
              return true;
            },
          }}
        >
          <Modal
            className={RiseIn}
            size="400"
            role="dialog"
            aria-label={t('Pages.switcher.title')}
            style={{ maxHeight: toRem(520), borderRadius: toRem(14) }}
          >
            <Box
              shrink="No"
              style={{ padding: config.space.S400, paddingBottom: 0 }}
              direction="Column"
            >
              <Input
                ref={inputRef}
                size="500"
                variant="Background"
                radii="400"
                outlined
                placeholder={t('Pages.switcher.placeholder')}
                aria-label={t('Pages.switcher.placeholder')}
                role="combobox"
                aria-expanded
                aria-controls="switcher-list"
                aria-activedescendant={items.length > 0 ? `switcher-${listFocus.index}` : undefined}
                before={<Icon size="200" src={Icons.Search} />}
                onChange={handleInputChange}
                onKeyDown={handleInputKeyDown}
              />
            </Box>
            <Box grow="Yes">
              {items.length === 0 ? (
                <Box
                  style={{ padding: `${config.space.S700} ${config.space.S400}` }}
                  grow="Yes"
                  direction="Column"
                  alignItems="Center"
                  gap="100"
                >
                  <Text size="T300">
                    {query ? t('Pages.switcher.none', { query }) : t('Pages.switcher.none_of_kind')}
                  </Text>
                  <Text size="T200" priority="300">
                    {t('Pages.switcher.none_hint')}
                  </Text>
                </Box>
              ) : (
                <Scroll ref={scrollRef} size="300" hideTrack>
                  <div
                    id="switcher-list"
                    role="listbox"
                    aria-label={t('Pages.switcher.title')}
                    style={{ padding: config.space.S200 }}
                  >
                    {groups.map((group, groupIndex) => {
                      const start = groups
                        .slice(0, groupIndex)
                        .reduce((sum, { items: before }) => sum + before.length, 0);
                      return (
                        <div
                          key={group.section}
                          role="group"
                          aria-label={t(SECTION_LABELS[group.section])}
                        >
                          <Text className={css.SectionLabel} size="L400" priority="300">
                            {t(SECTION_LABELS[group.section])}
                          </Text>
                          {group.items.map((item, itemIndex) =>
                            item.kind === 'action'
                              ? renderAction(item.action, start + itemIndex)
                              : renderRoom(item.roomId, start + itemIndex)
                          )}
                        </div>
                      );
                    })}
                  </div>
                </Scroll>
              )}
            </Box>
            <Line size="300" />
            <Box
              shrink="No"
              wrap="Wrap"
              gap="400"
              style={{ padding: `${config.space.S200} ${config.space.S400}` }}
            >
              <Text as="span" size="T200" priority="300" className={css.Hint}>
                <kbd className={css.Kbd}>↑</kbd>
                <kbd className={css.Kbd}>↓</kbd> {t('Pages.switcher.hint_move')}
              </Text>
              <Text as="span" size="T200" priority="300" className={css.Hint}>
                <kbd className={css.Kbd}>Enter</kbd> {t('Pages.switcher.hint_open')}
              </Text>
              <Text as="span" size="T200" priority="300" className={css.Hint}>
                <kbd className={css.Kbd}>#</kbd> {t('Pages.switcher.rooms')}
                <kbd className={css.Kbd}>@</kbd> {t('Pages.switcher.direct')}
                <kbd className={css.Kbd}>*</kbd> {t('Pages.switcher.spaces')}
              </Text>
            </Box>
          </Modal>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

/** The quick switcher (mod+k), the shortcuts list (mod+/) and what the switcher opens. */
export function SearchModalRenderer() {
  const [opened, setOpen] = useAtom(searchModalAtom);
  const [dialog, setDialog] = useState<SwitcherDialog>();
  const closeDialog = () => setDialog(undefined);

  useKeyDown(
    window,
    useCallback(
      (event) => {
        const switcher = isKeyHotkey('mod+k', event);
        // Some keyboards type "/" with shift.
        const shortcuts = isKeyHotkey(['mod+/', 'mod+shift+/'], event);
        if (!switcher && !shortcuts) return;
        event.preventDefault();
        if (switcher && opened) {
          setOpen(false);
          return;
        }
        if (shortcuts && dialog === 'shortcuts') {
          setDialog(undefined);
          return;
        }
        const portalContainer = document.getElementById('portalContainer');
        if (portalContainer && portalContainer.children.length > 0) return;
        if (switcher) setOpen(true);
        else setDialog('shortcuts');
      },
      [opened, setOpen, dialog]
    )
  );

  return (
    <>
      {opened && <Search requestClose={() => setOpen(false)} onDialog={setDialog} />}
      {dialog === 'shortcuts' && <ShortcutsDialog requestClose={closeDialog} />}
      {dialog === 'settings' && (
        <Modal500 requestClose={closeDialog}>
          <Settings requestClose={closeDialog} />
        </Modal500>
      )}
    </>
  );
}
