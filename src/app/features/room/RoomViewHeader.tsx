import React, { MouseEventHandler, forwardRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import FocusTrap from 'focus-trap-react';
import {
  Box,
  Avatar,
  Text,
  Overlay,
  OverlayCenter,
  OverlayBackdrop,
  IconButton,
  Icon,
  Menu,
  MenuItem,
  toRem,
  config,
  Line,
  PopOut,
  RectCords,
  Spinner,
  Button,
} from 'folds';
import { useNavigate } from 'react-router-dom';
import { useAtomValue, useSetAtom } from 'jotai';
import { Room } from 'matrix-js-sdk';
import { Icons } from '../../icons';
import { useStateEvent } from '../../hooks/useStateEvent';
import { PageHeader } from '../../components/page';
import { RoomAvatar, TintedInitials } from '../../components/room-avatar';
import { UserAvatar } from '../../components/user-avatar';
import { AvatarPresence, PresenceBadge } from '../../components/presence';
import { usePersonStatus } from '../status/usePersonStatus';
import { Presence, useUserPresence } from '../../hooks/useUserPresence';
import { UseStateProvider } from '../../components/UseStateProvider';
import { RoomTopicViewer } from '../../components/room-topic-viewer';
import { StateEvent } from '../../../types/matrix/room';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useIsDirectRoom, useRoom } from '../../hooks/useRoom';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { useSpaceOptionally } from '../../hooks/useSpace';
import {
  getHomeSearchPath,
  getSavedPath,
  getSpaceLobbyPath,
  getSpaceSearchPath,
  withSearchParam,
} from '../../pages/pathUtils';
import { getCanonicalAliasOrRoomId, isRoomAlias, mxcUrlToHttp } from '../../utils/matrix';
import { _SearchPathSearchParams } from '../../pages/paths';
import * as css from './RoomViewHeader.css';
import { HeaderAction } from './HeaderAction';
import { NotesFace } from '../notes/NotesFace';
import { useIsNotes } from '../notes/useNotes';
import { RoomAccessButton } from './RoomAccessButton';
import { useRoomThreadCount } from './useRoomThreadCount';
import { useRoomMembers } from '../../hooks/useRoomMembers';
import { useRoomUnread } from '../../state/hooks/unread';
import { usePowerLevelsContext } from '../../hooks/usePowerLevels';
import { markAsRead } from '../../utils/notifications';
import { roomToParentsAtom } from '../../state/room/roomToParents';
import { roomToUnreadAtom } from '../../state/room/roomToUnread';
import { copyToClipboard } from '../../utils/dom';
import { LeaveRoomPrompt } from '../../components/leave-room-prompt';
import { useRoomAvatar, useRoomName, useRoomTopic } from '../../hooks/useRoomMeta';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { stopPropagation } from '../../utils/keyboard';
import { getMatrixToRoom } from '../../plugins/matrix-to';
import { getViaServers } from '../../plugins/via-servers';
import { BackRouteHandler } from '../../components/BackRouteHandler';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useRoomPinnedEvents } from '../../hooks/useRoomPinnedEvents';
import { useOpenRoomSettings } from '../../state/hooks/roomSettings';
import { RoomNotificationModeSwitcher } from '../../components/RoomNotificationSwitcher';
import {
  getRoomNotificationMode,
  getRoomNotificationModeIcon,
  useRoomsNotificationPreferencesContext,
} from '../../hooks/useRoomsNotificationPreferences';
import { JumpToTime } from './jump-to-time';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { useRoomCreators } from '../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../hooks/useRoomPermissions';
import { InviteUserPrompt } from '../../components/invite-user-prompt';
import { ContainerColor } from '../../styles/ContainerColor.css';
import { useCallEmbed, useCallStart } from '../../hooks/useCallEmbed';
import { useLivekitSupport } from '../../hooks/useLivekitSupport';
import { webRTCSupported } from '../../utils/rtc';
import { RoomInfoTab, useRoomInfoPanel } from '../../state/roomInfoPanel';
import { taskEditorAtom } from '../tasks/taskEditorAtom';
import { useThreadParams } from './thread/useThreadParams';

type RoomMenuProps = {
  room: Room;
  requestClose: () => void;
};
const RoomMenu = forwardRef<HTMLDivElement, RoomMenuProps>(({ room, requestClose }, ref) => {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const notes = useIsNotes(room.roomId);
  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');
  const unread = useRoomUnread(room.roomId, roomToUnreadAtom);
  const powerLevels = usePowerLevelsContext();
  const creators = useRoomCreators(room);

  const permissions = useRoomPermissions(creators, powerLevels);
  const canInvite = permissions.action('invite', mx.getSafeUserId());
  const notificationPreferences = useRoomsNotificationPreferencesContext();
  const notificationMode = getRoomNotificationMode(notificationPreferences, room.roomId);
  const { navigateRoom } = useRoomNavigate();
  const navigate = useNavigate();

  const makeTask = useSetAtom(taskEditorAtom);
  const [invitePrompt, setInvitePrompt] = useState(false);

  const handleMarkAsRead = () => {
    markAsRead(mx, room.roomId, hideActivity);
    requestClose();
  };

  const handleInvite = () => {
    setInvitePrompt(true);
  };

  const handleCopyLink = () => {
    const roomIdOrAlias = getCanonicalAliasOrRoomId(mx, room.roomId);
    const viaServers = isRoomAlias(roomIdOrAlias) ? undefined : getViaServers(room);
    copyToClipboard(getMatrixToRoom(roomIdOrAlias, viaServers));
    requestClose();
  };

  const openSettings = useOpenRoomSettings();
  const parentSpace = useSpaceOptionally();
  const handleOpenSettings = () => {
    openSettings(room.roomId, parentSpace?.roomId);
    requestClose();
  };

  return (
    <Menu ref={ref} style={{ maxWidth: toRem(220), width: '100vw' }}>
      {invitePrompt && (
        <InviteUserPrompt
          room={room}
          requestClose={() => {
            setInvitePrompt(false);
            requestClose();
          }}
        />
      )}
      <Box direction="Column" gap="100" style={{ padding: config.space.S100 }}>
        {!notes && (
          <>
            <MenuItem
              onClick={handleMarkAsRead}
              size="300"
              after={<Icon size="100" src={Icons.CheckTwice} />}
              radii="300"
              disabled={!unread}
            >
              <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
                {t('Room.menu.mark_read')}
              </Text>
            </MenuItem>
            <RoomNotificationModeSwitcher roomId={room.roomId} value={notificationMode}>
              {(handleOpen, opened, changing) => (
                <MenuItem
                  size="300"
                  after={
                    changing ? (
                      <Spinner size="100" variant="Secondary" />
                    ) : (
                      <Icon size="100" src={getRoomNotificationModeIcon(notificationMode)} />
                    )
                  }
                  radii="300"
                  aria-pressed={opened}
                  onClick={handleOpen}
                >
                  <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
                    {t('Room.menu.notifications')}
                  </Text>
                </MenuItem>
              )}
            </RoomNotificationModeSwitcher>
          </>
        )}
        <MenuItem
          onClick={() => {
            navigate(getSavedPath());
            requestClose();
          }}
          size="300"
          after={<Icon size="100" src={Icons.Bookmark} />}
          radii="300"
        >
          <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
            {t('Room.header.saved')}
          </Text>
        </MenuItem>
        {room.maySendMessage() && (
          <MenuItem
            onClick={() => {
              requestClose();
              makeTask({ room });
            }}
            size="300"
            after={<Icon size="100" src={Icons.Tasks} />}
            radii="300"
          >
            <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
              {t('Tasks.create')}
            </Text>
          </MenuItem>
        )}
      </Box>
      <Line variant="Surface" size="300" />
      <Box direction="Column" gap="100" style={{ padding: config.space.S100 }}>
        {!notes && (
          <>
            <MenuItem
              onClick={handleInvite}
              variant="Primary"
              fill="None"
              size="300"
              after={<Icon size="100" src={Icons.UserPlus} />}
              radii="300"
              aria-pressed={invitePrompt}
              disabled={!canInvite}
            >
              <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
                {t('Room.menu.invite')}
              </Text>
            </MenuItem>
            <MenuItem
              onClick={handleCopyLink}
              size="300"
              after={<Icon size="100" src={Icons.Link} />}
              radii="300"
            >
              <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
                {t('Room.menu.copy_link')}
              </Text>
            </MenuItem>
            <MenuItem
              onClick={handleOpenSettings}
              size="300"
              after={<Icon size="100" src={Icons.Setting} />}
              radii="300"
            >
              <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
                {t('Room.menu.settings')}
              </Text>
            </MenuItem>
          </>
        )}
        <UseStateProvider initial={false}>
          {(promptJump, setPromptJump) => (
            <>
              <MenuItem
                onClick={() => setPromptJump(true)}
                size="300"
                after={<Icon size="100" src={Icons.RecentClock} />}
                radii="300"
                aria-pressed={promptJump}
              >
                <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
                  {t('Room.menu.jump_date')}
                </Text>
              </MenuItem>
              {promptJump && (
                <JumpToTime
                  onSubmit={(eventId) => {
                    setPromptJump(false);
                    navigateRoom(room.roomId, eventId);
                    requestClose();
                  }}
                  onCancel={() => setPromptJump(false)}
                />
              )}
            </>
          )}
        </UseStateProvider>
      </Box>
      {!notes && (
        <>
          <Line variant="Surface" size="300" />
          <Box direction="Column" gap="100" style={{ padding: config.space.S100 }}>
            <UseStateProvider initial={false}>
              {(promptLeave, setPromptLeave) => (
                <>
                  <MenuItem
                    onClick={() => setPromptLeave(true)}
                    variant="Critical"
                    fill="None"
                    size="300"
                    after={<Icon size="100" src={Icons.ArrowGoLeft} />}
                    radii="300"
                    aria-pressed={promptLeave}
                  >
                    <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
                      {t('Room.menu.leave')}
                    </Text>
                  </MenuItem>
                  {promptLeave && (
                    <LeaveRoomPrompt
                      roomId={room.roomId}
                      onDone={requestClose}
                      onCancel={() => setPromptLeave(false)}
                    />
                  )}
                </>
              )}
            </UseStateProvider>
          </Box>
        </>
      )}
    </Menu>
  );
});

type CallMenuProps = {
  onVoiceCall: () => void;
  onVideoCall: () => void;
  requestClose: () => void;
};
const CallMenu = forwardRef<HTMLDivElement, CallMenuProps>(
  ({ requestClose, onVoiceCall, onVideoCall }, ref) => {
    const { t } = useTranslation();
    const handleVoice = () => {
      onVoiceCall();
      requestClose();
    };
    const handleVideo = () => {
      onVideoCall();
      requestClose();
    };

    return (
      <Menu ref={ref} style={{ padding: config.space.S200, minWidth: toRem(150) }}>
        <Box direction="Column" gap="200">
          <Text size="L400">{t('Room.menu.start_call')}</Text>
          <Box direction="Column" gap="200">
            <Button
              size="300"
              variant="Primary"
              fill="Soft"
              outlined
              radii="300"
              before={<Icon size="100" src={Icons.Phone} filled />}
              onClick={handleVoice}
            >
              <Text size="B300">{t('Room.menu.voice')}</Text>
            </Button>
            <Button
              size="300"
              variant="Primary"
              radii="300"
              before={<Icon size="100" src={Icons.VideoCamera} filled />}
              onClick={handleVideo}
            >
              <Text size="B300">{t('Room.menu.video')}</Text>
            </Button>
          </Box>
        </Box>
      </Menu>
    );
  }
);

function CallButton() {
  const { t } = useTranslation();
  const room = useRoom();
  const direct = useIsDirectRoom();

  const callEmbed = useCallEmbed();
  const startCall = useCallStart(direct);
  const callStarted = callEmbed && callEmbed.roomId === room.roomId;
  const inAnotherCall = callEmbed && !callStarted;
  const [menuAnchor, setMenuAnchor] = useState<RectCords>();

  const handleOpenMenu: MouseEventHandler<HTMLButtonElement> = (evt) => {
    setMenuAnchor(evt.currentTarget.getBoundingClientRect());
  };

  return (
    <>
      <HeaderAction
        icon={Icons.VideoCamera}
        label={t('Desktop.room.call')}
        tooltip={inAnotherCall ? t('Room.menu.other_call') : undefined}
        active={!!menuAnchor}
        disabled={inAnotherCall || callStarted}
        onClick={handleOpenMenu}
        onContextMenu={(evt) => {
          evt.preventDefault();
          startCall(room, { microphone: true, video: true, sound: true });
        }}
      />
      <PopOut
        anchor={menuAnchor}
        position="Bottom"
        align="Center"
        content={
          <FocusTrap
            focusTrapOptions={{
              initialFocus: false,
              returnFocusOnDeactivate: false,
              onDeactivate: () => setMenuAnchor(undefined),
              clickOutsideDeactivates: true,
              isKeyForward: (evt: KeyboardEvent) => evt.key === 'ArrowDown',
              isKeyBackward: (evt: KeyboardEvent) => evt.key === 'ArrowUp',
              escapeDeactivates: stopPropagation,
            }}
          >
            <CallMenu
              onVideoCall={() => startCall(room, { microphone: true, video: true, sound: true })}
              onVoiceCall={() => startCall(room, { microphone: true, video: false, sound: true })}
              requestClose={() => setMenuAnchor(undefined)}
            />
          </FocusTrap>
        }
      />
    </>
  );
}

/** A direct chat shows the person: a circle, with their presence. A room shows its own avatar. */
function HeaderAvatar({
  room,
  dmUserId,
  src,
  name,
}: {
  room: Room;
  dmUserId?: string;
  src?: string;
  name: string;
}) {
  const presence = useUserPresence(dmUserId ?? '');
  const notes = useIsNotes(room.roomId);
  if (notes) {
    return (
      <Avatar size="300" radii="Pill" className={css.HeaderAvatar}>
        <NotesFace />
      </Avatar>
    );
  }
  if (dmUserId) {
    return (
      <AvatarPresence
        badge={
          presence &&
          presence.presence !== Presence.Offline && (
            <PresenceBadge presence={presence.presence} size="200" />
          )
        }
      >
        <Avatar size="300" radii="Pill" className={css.HeaderAvatar}>
          <UserAvatar userId={dmUserId} src={src} alt={name} />
        </Avatar>
      </AvatarPresence>
    );
  }
  return (
    <Avatar size="300" className={css.HeaderAvatar}>
      <RoomAvatar
        roomId={room.roomId}
        src={src}
        alt={name}
        renderFallback={() => <TintedInitials id={room.roomId} name={name} />}
      />
    </Avatar>
  );
}

export function RoomViewHeader({ callView }: { callView?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const mx = useMatrixClient();
  const useAuthentication = useMediaAuthentication();
  const screenSize = useScreenSizeContext();
  const room = useRoom();
  const space = useSpaceOptionally();
  const powerLevels = usePowerLevelsContext();
  const creators = useRoomCreators(room);
  const permissions = useRoomPermissions(creators, powerLevels);

  const hasCallPermission = permissions.stateEvent(
    StateEvent.GroupCallMemberPrefix,
    mx.getSafeUserId()
  );
  const livekitSupported = useLivekitSupport();
  const rtcSupported = webRTCSupported();

  const [menuAnchor, setMenuAnchor] = useState<RectCords>();
  const direct = useIsDirectRoom();
  const notes = useIsNotes(room.roomId);
  const dmUserId = direct && !notes ? room.guessDMUserId() : undefined;
  const presence = useUserPresence(dmUserId ?? '')?.presence;
  const status = usePersonStatus(dmUserId);
  // "Offline" also stands for "this server shares no presence", so it is not shown.
  let presenceLabel: string | undefined;
  if (dmUserId && presence === Presence.Online) presenceLabel = t('Room.header.online');
  if (dmUserId && presence === Presence.Unavailable) presenceLabel = t('Room.header.away');
  // What they are doing says more than being there.
  if (status) presenceLabel = status;

  // The space it was opened from; from Rooms, the one it belongs to.
  const parents = useAtomValue(roomToParentsAtom).get(room.roomId);
  const parent = Array.from(parents ?? [], (id) => mx.getRoom(id)).find(
    (candidate) => candidate?.getMyMembership() === 'join'
  );
  const homeSpace = direct ? undefined : space ?? parent;

  const pinnedEvents = useRoomPinnedEvents(room);
  const threadCount = useRoomThreadCount(room);
  const members = useRoomMembers(mx, room.roomId);
  const memberCount =
    members.filter(({ membership }) => membership === 'join').length || room.getJoinedMemberCount();
  const encryptionEvent = useStateEvent(room, StateEvent.RoomEncryption);
  const encryptedRoom = !!encryptionEvent;
  const avatarMxc = useRoomAvatar(room, direct);
  const roomName = useRoomName(room);
  const name = notes ? t('Notes.title') : roomName;
  const topic = useRoomTopic(room);
  const avatarUrl = avatarMxc
    ? mxcUrlToHttp(mx, avatarMxc, useAuthentication, 96, 96, 'crop') ?? undefined
    : undefined;

  const [infoTab, setInfoTab] = useRoomInfoPanel(room.roomId);
  const { threadList, openThreadList, closeThreadPanel } = useThreadParams();

  const handleSearchClick = () => {
    const searchParams: _SearchPathSearchParams = {
      rooms: room.roomId,
    };
    const path = space
      ? getSpaceSearchPath(getCanonicalAliasOrRoomId(mx, space.roomId))
      : getHomeSearchPath();
    navigate(withSearchParam(path, searchParams));
  };

  const handleOpenMenu: MouseEventHandler<HTMLButtonElement> = (evt) => {
    setMenuAnchor(evt.currentTarget.getBoundingClientRect());
  };

  const toggleInfo = (tab: RoomInfoTab) => {
    if (infoTab === tab) {
      setInfoTab(undefined);
      return;
    }
    closeThreadPanel();
    setInfoTab(tab);
  };

  return (
    <PageHeader
      className={ContainerColor({ variant: 'Surface' })}
      balance={screenSize === ScreenSize.Mobile}
    >
      <Box grow="Yes" gap="300">
        {screenSize === ScreenSize.Mobile && (
          <BackRouteHandler>
            {(onBack) => (
              <Box shrink="No" alignItems="Center">
                <IconButton fill="None" onClick={onBack}>
                  <Icon src={Icons.ArrowLeft} />
                </IconButton>
              </Box>
            )}
          </BackRouteHandler>
        )}
        <Box grow="Yes" alignItems="Center" gap="300">
          {screenSize !== ScreenSize.Mobile && (
            <HeaderAvatar room={room} dmUserId={dmUserId} src={avatarUrl} name={name} />
          )}
          <Box grow="Yes" direction="Column" style={{ minWidth: 0 }}>
            <Box alignItems="Baseline" style={{ minWidth: 0 }}>
              {homeSpace && (
                <>
                  <button
                    type="button"
                    className={css.HeaderSpace}
                    onClick={() =>
                      navigate(getSpaceLobbyPath(getCanonicalAliasOrRoomId(mx, homeSpace.roomId)))
                    }
                  >
                    {homeSpace.name}
                  </button>
                  <span className={css.HeaderSlash} aria-hidden>
                    /
                  </span>
                </>
              )}
              <Text as="h1" size="H5" className={css.HeaderName} truncate>
                {name}
              </Text>
            </Box>
            <Box alignItems="Center" className={css.HeaderFacts}>
              {presenceLabel && <span className={css.HeaderFact}>{presenceLabel}</span>}
              <RoomAccessButton
                room={room}
                members={members}
                personName={dmUserId && memberCount <= 2 ? name : undefined}
                expanded={infoTab === 'info'}
                onClick={() => toggleInfo('info')}
              />
              {topic && (
                <UseStateProvider initial={false}>
                  {(viewTopic, setViewTopic) => (
                    <>
                      <Overlay open={viewTopic} backdrop={<OverlayBackdrop />}>
                        <OverlayCenter>
                          <FocusTrap
                            focusTrapOptions={{
                              initialFocus: false,
                              clickOutsideDeactivates: true,
                              onDeactivate: () => setViewTopic(false),
                              escapeDeactivates: stopPropagation,
                            }}
                          >
                            <RoomTopicViewer
                              name={name}
                              topic={topic}
                              requestClose={() => setViewTopic(false)}
                            />
                          </FocusTrap>
                        </OverlayCenter>
                      </Overlay>
                      <Text
                        as="button"
                        type="button"
                        onClick={() => setViewTopic(true)}
                        className={css.HeaderTopic}
                        size="T200"
                        priority="400"
                        align="Left"
                        truncate
                      >
                        {topic}
                      </Text>
                    </>
                  )}
                </UseStateProvider>
              )}
            </Box>
          </Box>
        </Box>

        <Box shrink="No" alignItems="Center" gap="100">
          {!encryptedRoom && (
            <HeaderAction
              icon={Icons.Search}
              label={t('Desktop.room.search')}
              onClick={handleSearchClick}
            />
          )}
          <HeaderAction
            icon={Icons.Pin}
            label={t('Desktop.room.pinned')}
            count={pinnedEvents.length}
            active={infoTab === 'pinned'}
            onClick={() => toggleInfo('pinned')}
          />
          {!callView && (
            <HeaderAction
              icon={Icons.Thread}
              label={t('Desktop.room.threads')}
              count={threadCount}
              active={!!threadList}
              onClick={() => (threadList ? closeThreadPanel() : openThreadList('all'))}
            />
          )}
          {!notes && (
            <HeaderAction
              icon={Icons.User}
              label={t('Room.info.tab_people')}
              count={direct ? undefined : memberCount}
              active={infoTab === 'people'}
              onClick={() => toggleInfo('people')}
            />
          )}
          {!notes &&
            !room.isCallRoom() &&
            livekitSupported &&
            rtcSupported &&
            hasCallPermission && <CallButton />}
          <HeaderAction
            icon={Icons.VerticalDots}
            label={t('Desktop.nav.more')}
            align="End"
            active={!!menuAnchor}
            onClick={handleOpenMenu}
          />
          <PopOut
            anchor={menuAnchor}
            position="Bottom"
            align="End"
            content={
              <FocusTrap
                focusTrapOptions={{
                  initialFocus: false,
                  returnFocusOnDeactivate: false,
                  onDeactivate: () => setMenuAnchor(undefined),
                  clickOutsideDeactivates: true,
                  isKeyForward: (evt: KeyboardEvent) => evt.key === 'ArrowDown',
                  isKeyBackward: (evt: KeyboardEvent) => evt.key === 'ArrowUp',
                  escapeDeactivates: stopPropagation,
                }}
              >
                <RoomMenu room={room} requestClose={() => setMenuAnchor(undefined)} />
              </FocusTrap>
            }
          />
        </Box>
      </Box>
    </PageHeader>
  );
}
