import React, { ReactNode, useCallback, useRef } from 'react';
import { Box, Text, config } from 'folds';
import { EventType } from 'matrix-js-sdk';
import { ReactEditor } from 'slate-react';
import { useTranslation } from 'react-i18next';
import { isKeyHotkey } from 'is-hotkey';
import { RoomAgentDirectory } from '../agents/RoomAgentDirectory';
import { useStateEvent } from '../../hooks/useStateEvent';
import { StateEvent } from '../../../types/matrix/room';
import { usePowerLevelsContext } from '../../hooks/usePowerLevels';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useEditor } from '../../components/editor';
import { RoomInputPlaceholder } from './RoomInputPlaceholder';
import { RoomTimeline, RoomTimelinePhone } from './RoomTimeline';
import { RoomViewTyping } from './RoomViewTyping';
import { RoomTombstone } from './RoomTombstone';
import { PhoneComposerOptions, RoomInput } from './RoomInput';
import * as inputCss from './RoomInput.css';
import { ContentColumn } from './ContentColumn.css';
import { RoomViewFollowing, RoomViewFollowingPlaceholder } from './RoomViewFollowing';
import { Page } from '../../components/page';
import { useKeyDown } from '../../hooks/useKeyDown';
import { editableActiveElement } from '../../utils/dom';
import { settingsAtom } from '../../state/settings';
import { useSetting } from '../../state/hooks/settings';
import { useRoomPermissions } from '../../hooks/useRoomPermissions';
import { useRoomCreators } from '../../hooks/useRoomCreators';
import { useRoom } from '../../hooks/useRoom';
import { useThreadParams } from './thread/useThreadParams';
import { NotesKeyNotice } from '../notes/NotesKeyNotice';
import { useIsNotes } from '../notes/useNotes';
import { ForwardDialog } from './forward/ForwardDialog';

const FN_KEYS_REGEX = /^F\d+$/;
const shouldFocusMessageField = (evt: KeyboardEvent): boolean => {
  const { code } = evt;
  if (evt.metaKey || evt.altKey || evt.ctrlKey) {
    return false;
  }

  if (FN_KEYS_REGEX.test(code)) return false;

  if (
    code.startsWith('OS') ||
    code.startsWith('Meta') ||
    code.startsWith('Shift') ||
    code.startsWith('Alt') ||
    code.startsWith('Control') ||
    code.startsWith('Arrow') ||
    code.startsWith('Page') ||
    code.startsWith('End') ||
    code.startsWith('Home') ||
    code === 'Tab' ||
    code === 'Space' ||
    code === 'Enter' ||
    code === 'NumLock' ||
    code === 'ScrollLock'
  ) {
    return false;
  }

  return true;
};

/** Phones: the phone room screen's header, timeline and composer variants. */
export type RoomViewPhone = {
  /** Rendered above the timeline, inside the room's agent directory. */
  header: ReactNode;
  timeline: RoomTimelinePhone;
  composer: PhoneComposerOptions;
  /**
   * Opens the phone thread screen; the desktop thread panel has no place on phones.
   * `focusComposer` comes from "Reply in thread".
   */
  onOpenThread: (rootId: string, focusComposer?: boolean) => void;
};

export function RoomView({ eventId, phone }: { eventId?: string; phone?: RoomViewPhone }) {
  const roomInputRef = useRef<HTMLDivElement>(null);
  const roomViewRef = useRef<HTMLDivElement>(null);

  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');

  const room = useRoom();
  const { roomId } = room;
  const notes = useIsNotes(roomId);
  const { openThread } = useThreadParams();
  const editor = useEditor();

  const mx = useMatrixClient();
  const { t } = useTranslation();

  const tombstoneEvent = useStateEvent(room, StateEvent.RoomTombstone);
  const powerLevels = usePowerLevelsContext();
  const creators = useRoomCreators(room);

  const permissions = useRoomPermissions(creators, powerLevels);
  const canMessage = permissions.event(EventType.RoomMessage, mx.getSafeUserId());

  useKeyDown(
    window,
    useCallback(
      (evt) => {
        if (editableActiveElement()) return;
        const portalContainer = document.getElementById('portalContainer');
        if (portalContainer && portalContainer.children.length > 0) {
          return;
        }
        if (shouldFocusMessageField(evt) || isKeyHotkey('mod+v', evt)) {
          ReactEditor.focus(editor);
        }
      },
      [editor]
    )
  );

  const composerJSX = tombstoneEvent ? (
    <RoomTombstone
      roomId={roomId}
      body={tombstoneEvent.getContent().body}
      replacementRoomId={tombstoneEvent.getContent().replacement_room}
    />
  ) : (
    <>
      {canMessage && (
        <RoomInput
          room={room}
          editor={editor}
          roomId={roomId}
          fileDropContainerRef={roomViewRef}
          ref={roomInputRef}
          phone={phone?.composer}
        />
      )}
      {!canMessage && (
        <RoomInputPlaceholder
          style={{ padding: config.space.S200 }}
          alignItems="Center"
          justifyContent="Center"
        >
          <Text align="Center">{t('Room.composer.no_permission')}</Text>
        </RoomInputPlaceholder>
      )}
    </>
  );

  return (
    <RoomAgentDirectory key={roomId} room={room}>
      {phone?.header}
      <Page ref={roomViewRef}>
        {notes && <NotesKeyNotice phone={!!phone} />}
        <Box grow="Yes" direction="Column">
          <RoomTimeline
            key={roomId}
            room={room}
            eventId={eventId}
            roomInputRef={roomInputRef}
            editor={editor}
            onOpenThread={phone ? phone.onOpenThread : openThread}
            phone={phone?.timeline}
          />
          <RoomViewTyping room={room} />
        </Box>
        {phone ? (
          <div className={inputCss.PhoneComposerDock}>{composerJSX}</div>
        ) : (
          <Box shrink="No" direction="Column">
            <div className={ContentColumn} style={{ padding: `0 ${config.space.S400}` }}>
              {composerJSX}
            </div>
            {hideActivity || notes ? (
              <RoomViewFollowingPlaceholder />
            ) : (
              <RoomViewFollowing className={ContentColumn} room={room} />
            )}
          </Box>
        )}
      </Page>
      {!phone && <ForwardDialog />}
    </RoomAgentDirectory>
  );
}
