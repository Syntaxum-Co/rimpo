import React, { useEffect, useRef } from 'react';
import { Spinner } from 'folds';
import { EventType, Room } from 'matrix-js-sdk';
import { useLocation, useParams } from 'react-router-dom';
import { useAtom } from 'jotai';
import { ReactEditor } from 'slate-react';
import { useTranslation } from 'react-i18next';
import { useEditor } from '../../../../components/editor';
import { Page } from '../../../../components/page';
import { RoomAgentDirectory } from '../../../../features/agents/RoomAgentDirectory';
import { RoomInput } from '../../../../features/room/RoomInput';
import * as inputCss from '../../../../features/room/RoomInput.css';
import { RoomTimeline } from '../../../../features/room/RoomTimeline';
import { useLoadedThread } from '../../../../features/room/thread/ThreadPanel';
import { threadComposerFocusAtom } from '../../../../features/room/thread/useThreadParams';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import {
  PowerLevelsContextProvider,
  usePowerLevels,
  usePowerLevelsContext,
} from '../../../../hooks/usePowerLevels';
import { useIsDirectRoom, useRoom } from '../../../../hooks/useRoom';
import { useRoomCreators } from '../../../../hooks/useRoomCreators';
import { useRoomName } from '../../../../hooks/useRoomMeta';
import { useRoomPermissions } from '../../../../hooks/useRoomPermissions';
import { TopAppBar } from '../chrome';
import { roomPathOfThread } from '../data/roomInfo';
import { usePhoneComposer, usePhoneTimeline } from './PhoneRoom';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { ForwardSheet } from './ForwardSheet';
import * as css from './room.css';

/**
 * A thread as a pushed screen: main's thread timeline (root, then replies) and thread composer,
 * with the phone rows, long-press sheet and composer. Back returns to the room.
 */
function PhoneThreadView({ room, rootId }: { room: Room; rootId: string }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const editor = useEditor();
  const viewRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLDivElement>(null);
  const direct = useIsDirectRoom();
  const name = useRoomName(room);
  const { pathname } = useLocation();
  // A cold link to a thread has its room as the screen below.
  const back = usePhoneBack(roomPathOfThread(pathname));
  const thread = useLoadedThread(room, rootId);
  const [focusRequest, setFocusRequest] = useAtom(threadComposerFocusAtom);
  const timeline = usePhoneTimeline();
  const roomLabel = direct ? name : `#${name}`;
  const { composer, attachSheet } = usePhoneComposer(
    t('Phone.thread.placeholder'),
    t('Phone.thread.also_send', { room: roomLabel })
  );

  const powerLevels = usePowerLevelsContext();
  const creators = useRoomCreators(room);
  const permissions = useRoomPermissions(creators, powerLevels);
  const canMessage = permissions.event(EventType.RoomMessage, mx.getSafeUserId());

  // "Reply in thread" opens the thread with its composer ready to type, as main's panel does.
  useEffect(() => {
    if (!thread || focusRequest !== rootId) return;
    setFocusRequest(undefined);
    // Not cleared on re-render: clearing the request above re-runs this effect.
    window.setTimeout(() => ReactEditor.focus(editor), 100);
  }, [thread, focusRequest, rootId, editor, setFocusRequest]);

  return (
    <RoomAgentDirectory room={room}>
      <TopAppBar onBack={back} title={t('Phone.thread.title')} subtitle={roomLabel} />
      <Page ref={viewRef}>
        {thread === undefined && (
          <div className={css.threadState}>
            <Spinner variant="Secondary" size="400" />
          </div>
        )}
        {thread === null && (
          <div className={css.threadState} role="status">
            <p className={css.threadStateTitle}>{t('Phone.thread.not_found')}</p>
            <p className={css.note}>{t('Phone.thread.not_found_hint')}</p>
          </div>
        )}
        {thread && (
          <>
            <div className={css.threadTimeline}>
              <RoomTimeline
                key={thread.id}
                room={room}
                thread={thread}
                roomInputRef={inputRef}
                editor={editor}
                phone={timeline}
              />
            </div>
            <div className={inputCss.PhoneComposerDock}>
              {canMessage ? (
                <RoomInput
                  ref={inputRef}
                  room={room}
                  roomId={room.roomId}
                  editor={editor}
                  threadRootId={thread.id}
                  fileDropContainerRef={viewRef}
                  phone={composer}
                />
              ) : (
                <p className={css.threadReadOnly}>{t('Phone.thread.read_only')}</p>
              )}
            </div>
          </>
        )}
      </Page>
      {attachSheet}
      <ForwardSheet />
    </RoomAgentDirectory>
  );
}

/** The phone thread screen, `<room route>/thread/<root>/`. */
export function PhoneThread() {
  const { threadRootId } = useParams();
  const room = useRoom();
  const powerLevels = usePowerLevels(room);

  return (
    <PowerLevelsContextProvider value={powerLevels}>
      <div className={css.screen}>
        {threadRootId && <PhoneThreadView key={threadRootId} room={room} rootId={threadRootId} />}
      </div>
    </PowerLevelsContextProvider>
  );
}
