import React, { forwardRef, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Button, Icon, Menu, MenuItem, Text, config, toRem } from 'folds';
import { useNavigate } from 'react-router-dom';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { factoryRoomIdByActivity } from '../../../utils/sort';
import {
  NavActionButton,
  NavEmptyCenter,
  NavEmptyLayout,
  NavMenuButton,
} from '../../../components/nav';
import { getDirectCreatePath, getDirectRoomPath } from '../../pathUtils';
import { getCanonicalAliasOrRoomId } from '../../../utils/matrix';
import { NavFilterChips, RoomNavList } from '../../../features/room-nav';
import { roomToUnreadAtom } from '../../../state/room/roomToUnread';
import { useNavToActivePathMapper } from '../../../hooks/useNavToActivePathMapper';
import { NotesNavItem } from '../../../features/notes/NotesNavItem';
import { useDirectRooms, usePeopleRooms } from './useDirectRooms';
import { PageNav, PageNavContent, PageNavFilter, PageNavHeader } from '../../../components/page';
import { useRoomsUnread } from '../../../state/hooks/unread';
import { markAsRead } from '../../../utils/notifications';
import { useSetting } from '../../../state/hooks/settings';
import { settingsAtom } from '../../../state/settings';
import { useDirectCreateSelected } from '../../../hooks/router/useDirectSelected';
import { useRoomListRevision } from '../phone/hooks/usePreview';
import { useRoomListReady } from '../phone/hooks/useRoomListReady';

const NAV_ID = 'direct';
const CHATS_SECTION = 'direct';

type DirectMenuProps = {
  requestClose: () => void;
};
const DirectMenu = forwardRef<HTMLDivElement, DirectMenuProps>(({ requestClose }, ref) => {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');
  const rooms = useDirectRooms();
  const unread = useRoomsUnread(rooms, roomToUnreadAtom);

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

function DirectHeader() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const createSelected = useDirectCreateSelected();

  return (
    <PageNavHeader>
      <Box alignItems="Center" grow="Yes" gap="100">
        <Box grow="Yes">
          <Text size="H4" truncate>
            {t('Desktop.nav.direct')}
          </Text>
        </Box>
        <NavActionButton
          icon={Icons.SquarePen}
          label={t('Desktop.direct.create')}
          active={createSelected}
          onClick={() => navigate(getDirectCreatePath())}
        />
        <NavMenuButton icon={Icons.VerticalDots} label={t('Desktop.nav.more')}>
          {(requestClose) => <DirectMenu requestClose={requestClose} />}
        </NavMenuButton>
      </Box>
    </PageNavHeader>
  );
}

function DirectEmpty() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <NavEmptyCenter>
      <NavEmptyLayout
        icon={<Icon size="600" src={Icons.MessageCircle} />}
        title={
          <Text size="H5" align="Center">
            {t('Desktop.direct.empty_title')}
          </Text>
        }
        content={
          <Text size="T300" align="Center">
            {t('Desktop.direct.empty_text')}
          </Text>
        }
        options={
          <Button variant="Primary" size="300" onClick={() => navigate(getDirectCreatePath())}>
            <Text size="B300" truncate>
              {t('Desktop.direct.create')}
            </Text>
          </Button>
        }
      />
    </NavEmptyCenter>
  );
}

/** Direct: the conversation with oneself, then every direct message, newest activity first. */
export function Direct() {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  useNavToActivePathMapper(NAV_ID);
  const scrollRef = useRef<HTMLDivElement>(null);
  const directs = usePeopleRooms();
  const ready = useRoomListReady();
  // Changes with a message in any room, so a conversation moves up as it is written to.
  const revision = useRoomListRevision();
  const sections = useMemo(
    () => [{ id: CHATS_SECTION, roomIds: [...directs].sort(factoryRoomIdByActivity(mx)) }],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mx, directs, revision]
  );

  return (
    <PageNav workspace>
      <DirectHeader />
      {directs.length === 0 && (
        <>
          <Box direction="Column" style={{ padding: config.space.S200 }}>
            <NotesNavItem />
          </Box>
          {ready && <DirectEmpty />}
        </>
      )}
      {directs.length > 0 && (
        <>
          <PageNavFilter>
            <NavFilterChips navId={NAV_ID} roomIds={directs} />
          </PageNavFilter>
          <PageNavContent scrollRef={scrollRef}>
            <NotesNavItem />
            <RoomNavList
              navId={NAV_ID}
              sections={sections}
              sectionName={() => t('Desktop.direct.chats')}
              scrollRef={scrollRef}
              linkPath={(id) => getDirectRoomPath(getCanonicalAliasOrRoomId(mx, id))}
              isDirect={() => true}
            />
          </PageNavContent>
        </>
      )}
    </PageNav>
  );
}
