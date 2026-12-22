import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Header, Icon, IconButton, Spinner, Text, Tooltip, TooltipProvider } from 'folds';
import { EventType, Room, Thread } from 'matrix-js-sdk';
import { ReactEditor } from 'slate-react';
import { useAtom } from 'jotai';
import classNames from 'classnames';
import { Icons } from '../../../icons';
import { useEditor } from '../../../components/editor';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useRoomName } from '../../../hooks/useRoomMeta';
import { useIsDirectRoom } from '../../../hooks/useRoom';
import { usePowerLevelsContext } from '../../../hooks/usePowerLevels';
import { useRoomCreators } from '../../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../../hooks/useRoomPermissions';
import { ContainerColor } from '../../../styles/ContainerColor.css';
import { RoomAgentDirectory } from '../../agents/RoomAgentDirectory';
import { RoomTimeline } from '../RoomTimeline';
import { RoomInput } from '../RoomInput';
import { useRoomThread } from './useThreadInfo';
import { threadComposerFocusAtom } from './useThreadParams';
import * as css from './ThreadPanel.css';

/**
 * Loads the thread for a root event. On a reload with `?thread=` the SDK may not know the
 * thread yet, so the root is fetched and the thread created from it. `null` when it fails.
 */
export const useLoadedThread = (room: Room, rootId: string): Thread | undefined | null => {
  const mx = useMatrixClient();
  const known = useRoomThread(room, rootId);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (known) return undefined;
    let cancelled = false;
    setFailed(false);
    (async () => {
      try {
        const rootEvent =
          room.findEventById(rootId) ??
          mx.getEventMapper()(await mx.fetchRoomEvent(room.roomId, rootId));
        if (cancelled || room.getThread(rootId)) return;
        if (rootEvent.isRelation() || rootEvent.getRoomId() !== room.roomId) {
          setFailed(true);
          return;
        }
        room.createThread(rootId, rootEvent, [], true);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mx, room, rootId, known]);

  if (known) return known;
  return failed ? null : undefined;
};

type ThreadPanelProps = {
  room: Room;
  rootId: string;
  onClose: () => void;
  fullScreen?: boolean;
};

export function ThreadPanel({ room, rootId, onClose, fullScreen }: ThreadPanelProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const editor = useEditor();
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLDivElement>(null);
  const roomName = useRoomName(room);
  const direct = useIsDirectRoom();
  const thread = useLoadedThread(room, rootId);
  const [focusRequest, setFocusRequest] = useAtom(threadComposerFocusAtom);

  const powerLevels = usePowerLevelsContext();
  const creators = useRoomCreators(room);
  const permissions = useRoomPermissions(creators, powerLevels);
  const canMessage = permissions.event(EventType.RoomMessage, mx.getSafeUserId());

  // "Reply in thread" opens the panel with its composer ready to type.
  useEffect(() => {
    if (!thread || focusRequest !== rootId) return;
    setFocusRequest(undefined);
    setTimeout(() => ReactEditor.focus(editor), 100);
  }, [thread, focusRequest, rootId, editor, setFocusRequest]);

  return (
    <Box
      ref={panelRef}
      className={classNames(
        css.ThreadPanel,
        fullScreen && css.ThreadPanelFullScreen,
        ContainerColor({ variant: 'Surface' })
      )}
      direction="Column"
      shrink="No"
      role="complementary"
      aria-label={t('Room.thread.title')}
    >
      <Header className={css.ThreadPanelHeader} variant="Background" size="600">
        <Box grow="Yes" alignItems="Center" gap="200">
          {fullScreen && (
            <IconButton variant="Background" onClick={onClose} aria-label={t('Room.thread.back')}>
              <Icon src={Icons.ArrowLeft} />
            </IconButton>
          )}
          <Box grow="Yes" direction="Column" style={{ minWidth: 0 }}>
            <Text size="H5" truncate>
              {t('Phone.thread.title')}
            </Text>
            <Text size="T200" priority="300" truncate>
              {direct ? roomName : `#${roomName}`}
            </Text>
          </Box>
          {!fullScreen && (
            <TooltipProvider
              position="Bottom"
              align="End"
              offset={4}
              tooltip={
                <Tooltip>
                  <Text>{t('Desktop.thread.close')}</Text>
                </Tooltip>
              }
            >
              {(triggerRef) => (
                <IconButton
                  ref={triggerRef}
                  variant="Background"
                  onClick={onClose}
                  aria-label={t('Room.info.close')}
                >
                  <Icon src={Icons.Cross} />
                </IconButton>
              )}
            </TooltipProvider>
          )}
        </Box>
      </Header>
      {thread === undefined && (
        <Box grow="Yes" alignItems="Center" justifyContent="Center">
          <Spinner variant="Secondary" size="400" />
        </Box>
      )}
      {thread === null && (
        <Box grow="Yes" direction="Column" alignItems="Center" justifyContent="Center" gap="200">
          <Icon size="400" src={Icons.Thread} />
          <Text size="H6">{t('Phone.thread.not_found')}</Text>
          <Text size="T300" priority="300" align="Center">
            {t('Phone.thread.not_found_hint')}
          </Text>
        </Box>
      )}
      {thread && (
        <RoomAgentDirectory room={room}>
          <Box grow="Yes" direction="Column" style={{ minHeight: 0 }}>
            <RoomTimeline
              key={thread.id}
              room={room}
              thread={thread}
              roomInputRef={inputRef}
              editor={editor}
            />
          </Box>
          <Box shrink="No" direction="Column" className={css.ThreadPanelComposer}>
            {canMessage ? (
              <RoomInput
                ref={inputRef}
                room={room}
                roomId={room.roomId}
                editor={editor}
                threadRootId={thread.id}
                fileDropContainerRef={panelRef}
              />
            ) : (
              <Text size="T300" priority="300" align="Center">
                {t('Phone.thread.read_only')}
              </Text>
            )}
          </Box>
        </RoomAgentDirectory>
      )}
    </Box>
  );
}
