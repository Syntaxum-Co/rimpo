import React, { useCallback, useEffect } from 'react';
import { Box, Line } from 'folds';
import { useParams } from 'react-router-dom';
import { isKeyHotkey } from 'is-hotkey';
import { useAtomValue } from 'jotai';
import { RoomView } from './RoomView';
import { MembersDrawer } from './MembersDrawer';
import { ScreenSize, useScreenSizeContext } from '../../hooks/useScreenSize';
import { useSetting } from '../../state/hooks/settings';
import { settingsAtom } from '../../state/settings';
import { PowerLevelsContextProvider, usePowerLevels } from '../../hooks/usePowerLevels';
import { useRoom } from '../../hooks/useRoom';
import { useKeyDown } from '../../hooks/useKeyDown';
import { markAsRead } from '../../utils/notifications';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useRoomMembers } from '../../hooks/useRoomMembers';
import { CallView } from '../call/CallView';
import { RoomViewHeader } from './RoomViewHeader';
import { callChatAtom } from '../../state/callEmbed';
import { CallChatView } from './CallChatView';
import { useCallEmbed } from '../../hooks/useCallEmbed';
import { useCallMembers, useCallSession } from '../../hooks/useCall';
import { useRoomPeopleDrawer } from '../../state/roomPeopleDrawer';
import * as css from './Room.css';
import { ThreadPanel } from './thread/ThreadPanel';
import { ThreadList } from './thread/ThreadList';
import { useThreadParams } from './thread/useThreadParams';

export function Room() {
  const { eventId } = useParams();
  const room = useRoom();
  const mx = useMatrixClient();

  const callSession = useCallSession(room);
  const callMembers = useCallMembers(callSession);
  const callEmbed = useCallEmbed();

  const [isDrawer, setDrawer] = useRoomPeopleDrawer(room.roomId);
  const { threadId, threadList, openThread, openThreadList, closeThreadPanel } = useThreadParams();
  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');
  const screenSize = useScreenSizeContext();
  const powerLevels = usePowerLevels(room);
  const members = useRoomMembers(mx, room.roomId);
  const chat = useAtomValue(callChatAtom);

  useKeyDown(
    window,
    useCallback(
      (evt) => {
        if (isKeyHotkey('escape', evt)) {
          markAsRead(mx, room.roomId, hideActivity);
        }
      },
      [mx, room.roomId, hideActivity]
    )
  );

  const callView = callEmbed?.roomId === room.roomId || room.isCallRoom() || callMembers.length > 0;

  // The thread panel takes the member list's place.
  useEffect(() => {
    if (threadId || threadList) setDrawer(false);
  }, [threadId, threadList, setDrawer]);

  const threadPanel =
    !callView && threadId ? (
      <ThreadPanel
        key={threadId}
        room={room}
        rootId={threadId}
        onClose={closeThreadPanel}
        fullScreen={screenSize === ScreenSize.Mobile}
      />
    ) : null;
  const threadListPanel =
    !callView && !threadPanel && threadList ? (
      <ThreadList
        room={room}
        filter={threadList}
        onFilterChange={openThreadList}
        onOpenThread={(rootId) => openThread(rootId)}
        onClose={closeThreadPanel}
        fullScreen={screenSize === ScreenSize.Mobile}
      />
    ) : null;
  const sidePanel = threadPanel ?? threadListPanel;

  return (
    <PowerLevelsContextProvider value={powerLevels}>
      <Box grow="Yes" className={css.RoomLayout}>
        {callView && (screenSize === ScreenSize.Desktop || !chat) && (
          <Box grow="Yes" direction="Column">
            <RoomViewHeader callView />
            <Box grow="Yes">
              <CallView />
            </Box>
          </Box>
        )}
        {!callView && sidePanel && screenSize === ScreenSize.Mobile && sidePanel}
        {!callView && !(sidePanel && screenSize === ScreenSize.Mobile) && (
          <Box grow="Yes" direction="Column">
            <RoomViewHeader />
            <Box grow="Yes">
              <RoomView eventId={eventId} />
            </Box>
          </Box>
        )}

        {callView && chat && (
          <>
            {screenSize === ScreenSize.Desktop && (
              <Line variant="Background" direction="Vertical" size="300" />
            )}
            <CallChatView />
          </>
        )}
        {sidePanel && screenSize !== ScreenSize.Mobile && (
          <Box className={css.MembersDrawerDock}>
            <Line variant="Background" direction="Vertical" size="300" />
            {sidePanel}
          </Box>
        )}
        {!callView && !sidePanel && screenSize === ScreenSize.Desktop && isDrawer && (
          <Box className={css.MembersDrawerDock}>
            <Line variant="Background" direction="Vertical" size="300" />
            <MembersDrawer key={room.roomId} room={room} members={members} />
          </Box>
        )}
      </Box>
    </PowerLevelsContextProvider>
  );
}
