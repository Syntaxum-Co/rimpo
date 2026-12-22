import React, { forwardRef, useMemo, useRef, useState } from 'react';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Icon, IconButton, Menu, MenuItem, Text, config, toRem } from 'folds';
import { Icons } from '../../../icons';
import {
  NavActionButton,
  NavEmptyCenter,
  NavEmptyLayout,
  NavMenuButton,
} from '../../../components/nav';
import {
  encodeSearchParamValueArray,
  getDirectPath,
  getExplorePath,
  getHomeCreatePath,
  getHomeRoomPath,
  getHomeSearchPath,
  getSpaceLobbyPath,
  withSearchParam,
} from '../../pathUtils';
import { getCanonicalAliasOrRoomId } from '../../../utils/matrix';
import { useHomeSearchSelected } from '../../../hooks/router/useHomeSelected';
import { useHomeRooms } from './useHomeRooms';
import { DIRECT_SECTION, OTHER_ROOMS_SECTION, useHomeSections } from './useHomeSections';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { NavFilterChips, RoomNavList } from '../../../features/room-nav';
import { mDirectAtom } from '../../../state/mDirectList';
import { roomToUnreadAtom } from '../../../state/room/roomToUnread';
import { useNavToActivePathMapper } from '../../../hooks/useNavToActivePathMapper';
import { PageNav, PageNavHeader, PageNavContent, PageNavFilter } from '../../../components/page';
import { useRoomsUnread } from '../../../state/hooks/unread';
import { markAsRead } from '../../../utils/notifications';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { JoinAddressPrompt } from '../../../components/join-address-prompt';
import { useRoomListReady } from '../phone/hooks/useRoomListReady';
import { _RoomSearchParams } from '../../paths';

const NAV_ID = 'home';

type HomeMenuProps = {
  requestClose: () => void;
};
const HomeMenu = forwardRef<HTMLDivElement, HomeMenuProps>(({ requestClose }, ref) => {
  const { t } = useTranslation();
  const rooms = useHomeRooms();
  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');
  const unread = useRoomsUnread(rooms, roomToUnreadAtom);
  const mx = useMatrixClient();

  const handleMarkAsRead = () => {
    if (!unread) return;
    rooms.forEach((rId) => markAsRead(mx, rId, hideActivity));
    requestClose();
  };

  return (
    <Menu ref={ref} style={{ maxWidth: toRem(200), width: '100vw' }}>
      <Box direction="Column" gap="100" style={{ padding: config.space.S100 }}>
        <MenuItem
          onClick={handleMarkAsRead}
          size="300"
          after={<Icon size="100" src={Icons.CheckTwice} />}
          radii="300"
          aria-disabled={!unread}
        >
          <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
            {t('Desktop.nav.mark_read')}
          </Text>
        </MenuItem>
      </Box>
    </Menu>
  );
});

/** Create a room, or join one by its address. */
const AddMenu = forwardRef<HTMLDivElement, HomeMenuProps & { onJoin: () => void }>(
  ({ requestClose, onJoin }, ref) => {
    const { t } = useTranslation();
    const navigate = useNavigate();

    return (
      <Menu ref={ref} style={{ maxWidth: toRem(200), width: '100vw' }}>
        <Box direction="Column" gap="100" style={{ padding: config.space.S100 }}>
          <MenuItem
            onClick={() => {
              requestClose();
              navigate(getHomeCreatePath());
            }}
            size="300"
            after={<Icon size="100" src={Icons.Plus} />}
            radii="300"
          >
            <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
              {t('Desktop.home.create_room')}
            </Text>
          </MenuItem>
          <MenuItem
            onClick={() => {
              requestClose();
              onJoin();
            }}
            size="300"
            after={<Icon size="100" src={Icons.Link} />}
            radii="300"
          >
            <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
              {t('Desktop.home.join_address')}
            </Text>
          </MenuItem>
        </Box>
      </Menu>
    );
  }
);

function HomeHeader() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const searchSelected = useHomeSearchSelected();
  const [joinPrompt, setJoinPrompt] = useState(false);

  return (
    <PageNavHeader>
      <Box alignItems="Center" grow="Yes" gap="100">
        <Box grow="Yes">
          <Text size="H4" truncate>
            {t('Desktop.nav.home')}
          </Text>
        </Box>
        <NavActionButton
          icon={Icons.Search}
          label={t('Desktop.home.search')}
          active={searchSelected}
          onClick={() => navigate(getHomeSearchPath())}
        />
        <NavMenuButton icon={Icons.Plus} label={t('Desktop.shell.add')}>
          {(requestClose) => (
            <AddMenu requestClose={requestClose} onJoin={() => setJoinPrompt(true)} />
          )}
        </NavMenuButton>
        <NavMenuButton icon={Icons.VerticalDots} label={t('Desktop.nav.more')}>
          {(requestClose) => <HomeMenu requestClose={requestClose} />}
        </NavMenuButton>
      </Box>
      {joinPrompt && (
        <JoinAddressPrompt
          onCancel={() => setJoinPrompt(false)}
          onOpen={(roomIdOrAlias, viaServers, eventId) => {
            setJoinPrompt(false);
            const path = getHomeRoomPath(roomIdOrAlias, eventId);
            navigate(
              viaServers
                ? withSearchParam<_RoomSearchParams>(path, {
                    viaServers: encodeSearchParamValueArray(viaServers),
                  })
                : path
            );
          }}
        />
      )}
    </PageNavHeader>
  );
}

function HomeEmpty() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <NavEmptyCenter>
      <NavEmptyLayout
        icon={<Icon size="600" src={Icons.Hash} />}
        title={
          <Text size="H5" align="Center">
            {t('Desktop.home.empty_title')}
          </Text>
        }
        content={
          <Text size="T300" align="Center">
            {t('Desktop.home.empty_text')}
          </Text>
        }
        options={
          <>
            <Button onClick={() => navigate(getHomeCreatePath())} variant="Primary" size="300">
              <Text size="B300" truncate>
                {t('Desktop.home.create_room')}
              </Text>
            </Button>
            <Button
              onClick={() => navigate(getExplorePath())}
              variant="Secondary"
              fill="Soft"
              size="300"
            >
              <Text size="B300" truncate>
                {t('Desktop.home.explore')}
              </Text>
            </Button>
          </>
        }
      />
    </NavEmptyCenter>
  );
}

/**
 * Rooms: every joined room, by space, then those in no space, then recent direct messages. All open
 * here, beside this list; a space's title has a way into the space itself.
 */
export function Home() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  useNavToActivePathMapper(NAV_ID);
  const scrollRef = useRef<HTMLDivElement>(null);
  const ready = useRoomListReady();
  const sections = useHomeSections();
  const roomIds = useMemo(() => sections.flatMap((section) => section.roomIds), [sections]);
  // The chip counts rooms, as the rail does; direct messages have their own count under Direct.
  const countedIds = useMemo(
    () => sections.flatMap(({ id, roomIds: ids }) => (id === DIRECT_SECTION ? [] : ids)),
    [sections]
  );
  const hasSpaces = sections.some(({ id }) => id !== OTHER_ROOMS_SECTION && id !== DIRECT_SECTION);
  const directs = useAtomValue(mDirectAtom);

  const sectionName = (id: string) => {
    if (id === DIRECT_SECTION) return t('Desktop.nav.direct');
    if (id !== OTHER_ROOMS_SECTION) return mx.getRoom(id)?.name ?? id;
    return t(hasSpaces ? 'Desktop.shell.other_rooms' : 'Desktop.home.rooms');
  };

  return (
    <PageNav workspace>
      <HomeHeader />
      {ready && roomIds.length === 0 && <HomeEmpty />}
      {roomIds.length > 0 && (
        <>
          <PageNavFilter>
            <NavFilterChips navId={NAV_ID} roomIds={countedIds} />
          </PageNavFilter>
          <PageNavContent scrollRef={scrollRef}>
            <RoomNavList
              navId={NAV_ID}
              sections={sections}
              sectionName={sectionName}
              sectionAction={(id) =>
                id === OTHER_ROOMS_SECTION ? null : (
                  <IconButton
                    size="300"
                    radii="300"
                    variant="Background"
                    fill="None"
                    aria-label={t('Desktop.shell.open_space', { name: sectionName(id) })}
                    title={t('Desktop.shell.open_space', { name: sectionName(id) })}
                    onClick={() =>
                      navigate(
                        id === DIRECT_SECTION
                          ? getDirectPath()
                          : getSpaceLobbyPath(getCanonicalAliasOrRoomId(mx, id))
                      )
                    }
                  >
                    <Icon size="50" src={Icons.ArrowRight} />
                  </IconButton>
                )
              }
              scrollRef={scrollRef}
              linkPath={(id) => getHomeRoomPath(getCanonicalAliasOrRoomId(mx, id))}
              isDirect={(id) => directs.has(id)}
              unique
            />
          </PageNavContent>
        </>
      )}
    </PageNav>
  );
}
