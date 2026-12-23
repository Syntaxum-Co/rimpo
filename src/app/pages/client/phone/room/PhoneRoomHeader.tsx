import React, { useCallback, useEffect, useState } from 'react';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icon } from 'folds';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useIsDirectRoom, useRoom } from '../../../../hooks/useRoom';
import { useIsNotes } from '../../../../features/notes/useNotes';
import { useRoomName } from '../../../../hooks/useRoomMeta';
import { useRoomMembers } from '../../../../hooks/useRoomMembers';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { useSpaceOptionally } from '../../../../hooks/useSpace';
import { usePersonStatus } from '../../../../features/status/usePersonStatus';
import { Presence, useUserPresence } from '../../../../hooks/useUserPresence';
import { roomToParentsAtom } from '../../../../state/room/roomToParents';
import { getCanonicalAliasOrRoomId } from '../../../../utils/matrix';
import { getDirectRoomAvatarUrl, getRoomAvatarUrl } from '../../../../utils/room';
import { useRoomAgentDirectory } from '../../../../features/agents/RoomAgentDirectory';
import { useCallableRoomAgents } from '../../../../features/agents/RoomAgentControl';
import {
  getHomeSearchPath,
  getSavedPath,
  getTasksPath,
  getSpaceSearchPath,
  withSearchParam,
} from '../../../pathUtils';
import { _SearchPathSearchParams } from '../../../paths';
import { afterLayersClose, BottomSheet, ListRow, TopAppBar, TopAppBarAction } from '../chrome';
import { ActionRow } from '../conversations/RoomActionsSheet';
import { ConversationFace, PhoneAvatar } from '../chrome/PhoneAvatar';
import { pendingAskAtom } from '../state';
import { pendingAskFor } from '../data/agents';
import { RoomNotificationsSheet } from './RoomNotificationsSheet';
import { AskAgentSheet } from './AskAgentSheet';
import { PinnedSheet } from './PinnedSheet';
import { useConnectionLabel } from '../hooks/useConnectionStatus';
import { phoneCallOpenAtom, useRoomCall } from '../call/useRoomCall';
import { CallBanner } from '../call/CallBanner';
import { sheetIcon } from '../conversations/conversations.css';
import * as css from './room.css';

type Sheet = 'menu' | 'call' | 'pinned' | 'notifications' | 'agents' | 'busy';

/** "N members · Space" for rooms; "Online" for a direct chat partner who is online. */
const useSubtitle = (): string | undefined => {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const room = useRoom();
  const direct = useIsDirectRoom();
  const members = useRoomMembers(mx, room.roomId);
  const space = useSpaceOptionally();
  const roomToParents = useAtomValue(roomToParentsAtom);
  const notes = useIsNotes(room.roomId);
  const presence = useUserPresence(direct && !notes ? room.guessDMUserId() : '');
  const status = usePersonStatus(direct && !notes ? room.guessDMUserId() : undefined);
  if (notes) return t('Notes.only_you');
  if (direct && status) return status;
  if (direct) return presence?.presence === Presence.Online ? t('Phone.room.online') : undefined;
  const joined = members.filter((member) => member.membership === 'join').length;
  const count = t('Phone.room.members', { count: joined });
  const parentId = space?.roomId ?? Array.from(roomToParents.get(room.roomId) ?? [])[0];
  const spaceName = parentId ? mx.getRoom(parentId)?.name : undefined;
  return spaceName ? `${count} · ${spaceName}` : count;
};

/** The room's top app bar, with its overflow menu and the sheets it opens. */
export function PhoneRoomHeader({
  onBack,
  onRoomInfo,
}: {
  onBack: () => void;
  /** Opens Room info in place of the current history entry (the menu sheet's). */
  onRoomInfo: () => void;
}) {
  const mx = useMatrixClient();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { navigateRoom } = useRoomNavigate();
  const authenticated = useMediaAuthentication();
  const room = useRoom();
  const direct = useIsDirectRoom();
  const dmUserId = direct ? room.guessDMUserId() : undefined;
  const notes = useIsNotes(room.roomId);
  const roomName = useRoomName(room);
  const name = notes ? t('Notes.title') : roomName;
  const space = useSpaceOptionally();
  const subtitle = useSubtitle();
  const connection = useConnectionLabel();
  const agents = useCallableRoomAgents(room, useRoomAgentDirectory());
  const [sheet, setSheet] = useState<Sheet>();
  // The agent "Ask in a room" chose is preselected only for the sheet it opened.
  const [askAgent, setAskAgent] = useState<string>();
  const closeSheet = useCallback(() => {
    setSheet(undefined);
    setAskAgent(undefined);
  }, []);
  const [pendingAsk, setPendingAsk] = useAtom(pendingAskAtom);
  const call = useRoomCall(room, direct);
  const setCallOpen = useSetAtom(phoneCallOpenAtom);
  const busyRoomName = useRoomName(call.elsewhere ?? room);
  // One call at a time: starting another while in one explains instead.
  const startCall = (video: boolean) => {
    if (call.elsewhere) {
      setSheet('busy');
      return;
    }
    setSheet(undefined);
    call.start(video);
  };

  // Voice or video, as on desktop; in a call elsewhere, that comes first.
  const openCallSheet = () => setSheet(call.elsewhere ? 'busy' : 'call');

  // "Ask in a room" from the Agents tab: open the request sheet for that agent once the room
  // offers it (the room's directory may still be loading), then forget the request.
  const pendingAgent = pendingAskFor(pendingAsk, room.roomId, Date.now());
  const pendingCallable = agents.some(({ matrixUserId }) => matrixUserId === pendingAgent);
  useEffect(() => {
    if (!pendingAgent || !pendingCallable) return;
    setPendingAsk(undefined);
    setAskAgent(pendingAgent);
    setSheet('agents');
  }, [pendingAgent, pendingCallable, setPendingAsk]);
  // Strictly one-shot: leaving the room drops a request it never got to open.
  const currentRoomId = room.roomId;
  useEffect(
    () => () =>
      setPendingAsk((pending) => (pending?.roomId === currentRoomId ? undefined : pending)),
    [currentRoomId, setPendingAsk]
  );

  const avatarSrc = direct
    ? getDirectRoomAvatarUrl(mx, room, 96, authenticated)
    : getRoomAvatarUrl(mx, room, 96, authenticated);

  // Screens opened from a sheet replace the sheet's back entry, so back skips it.
  const handleSearch = () => {
    const searchParams: _SearchPathSearchParams = { rooms: room.roomId };
    const path = space
      ? getSpaceSearchPath(getCanonicalAliasOrRoomId(mx, space.roomId))
      : getHomeSearchPath();
    setSheet(undefined);
    navigate(withSearchParam(path, searchParams), { replace: true });
  };

  // The pinned message opens on this same screen: once the sheet is gone, the room's own entry
  // becomes the message's, so one back still leaves the room.
  const handlePinnedOpen = (roomId: string, eventId: string) => {
    setSheet(undefined);
    afterLayersClose(() => navigateRoom(roomId, eventId, { replace: true }));
  };

  const handleRoomInfo = () => {
    setSheet(undefined);
    onRoomInfo();
  };

  return (
    <>
      <TopAppBar
        onBack={onBack}
        leading={
          <PhoneAvatar size={32} shape={direct ? 'circle' : 'square'}>
            <ConversationFace roomId={room.roomId} name={name} src={avatarSrc} userId={dmUserId} />
          </PhoneAvatar>
        }
        title={
          <>
            {!direct && (
              <span className={css.hash} aria-hidden>
                #
              </span>
            )}
            {name}
          </>
        }
        subtitle={subtitle}
        status={connection}
        onHeading={handleRoomInfo}
        headingLabel={t('Phone.room.info')}
        headingChevron={false}
        actions={
          <>
            {agents.length > 0 && (
              <TopAppBarAction
                icon={Icons.Bot}
                label={t('Phone.room.ask_agent')}
                onClick={() => setSheet('agents')}
              />
            )}
            {call.canCall && !notes && (
              <TopAppBarAction
                icon={call.here ? Icons.Phone : Icons.VideoCamera}
                label={call.here ? t('Phone.call.go_to_call') : t('Phone.call.start')}
                onClick={() => (call.here ? startCall(false) : openCallSheet())}
              />
            )}
            <TopAppBarAction
              icon={Icons.EllipsisVertical}
              label={t('Phone.room.more')}
              onClick={() => setSheet('menu')}
            />
          </>
        }
      />
      <CallBanner room={room} call={call} />
      <BottomSheet open={sheet === 'menu'} onClose={closeSheet} title={name}>
        {call.blocked && !notes && (
          <ListRow
            height={72}
            leading={
              <span className={sheetIcon}>
                <Icon src={Icons.VideoCamera} size="200" />
              </span>
            }
            title={t('Phone.call.start')}
            subtitle={
              call.blocked === 'server' ? t('Phone.call.unsupported') : t('Phone.call.not_allowed')
            }
          />
        )}
        <ActionRow icon={Icons.Search} label={t('Phone.room.search')} onClick={handleSearch} />
        {/* One sheet hands over to the other; both back entries unwind together later. */}
        <ActionRow
          icon={Icons.Pin}
          label={t('Phone.room.pinned')}
          onClick={() => setSheet('pinned')}
        />
        <ActionRow
          icon={Icons.Bookmark}
          label={t('Room.header.saved')}
          onClick={() => {
            setSheet(undefined);
            navigate(getSavedPath(), { replace: true });
          }}
        />
        <ActionRow
          icon={Icons.Tasks}
          label={t('Tasks.mine')}
          onClick={() => {
            setSheet(undefined);
            navigate(getTasksPath(), { replace: true });
          }}
        />
        {!notes && (
          <ActionRow
            icon={Icons.Bell}
            label={t('Phone.notifications.title')}
            onClick={() => setSheet('notifications')}
          />
        )}
        <ActionRow icon={Icons.Info} label={t('Phone.room.info')} onClick={handleRoomInfo} />
      </BottomSheet>
      <BottomSheet open={sheet === 'call'} onClose={closeSheet} title={t('Phone.call.start')}>
        <ActionRow
          icon={Icons.VideoCamera}
          label={t('Phone.call.video')}
          onClick={() => startCall(true)}
        />
        <ActionRow
          icon={Icons.Phone}
          label={t('Phone.call.voice')}
          onClick={() => startCall(false)}
        />
      </BottomSheet>
      <BottomSheet open={sheet === 'busy'} onClose={closeSheet} title={t('Phone.call.busy_title')}>
        <p className={css.sheetNote}>{t('Phone.call.busy_body', { name: busyRoomName })}</p>
        <ActionRow
          icon={Icons.Phone}
          label={t('Phone.call.go_to_call')}
          onClick={() => {
            setSheet(undefined);
            setCallOpen(true);
          }}
        />
      </BottomSheet>
      <PinnedSheet
        room={room}
        open={sheet === 'pinned'}
        onClose={closeSheet}
        onOpen={handlePinnedOpen}
      />
      <RoomNotificationsSheet
        roomId={room.roomId}
        open={sheet === 'notifications'}
        onClose={closeSheet}
      />
      {agents.length > 0 && (
        <AskAgentSheet
          room={room}
          agents={agents}
          preferred={askAgent}
          open={sheet === 'agents'}
          onClose={closeSheet}
        />
      )}
    </>
  );
}
