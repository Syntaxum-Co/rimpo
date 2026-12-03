import React, { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Room } from 'matrix-js-sdk';
import { useSetAtom } from 'jotai';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RoomView, RoomViewPhone } from '../../../../features/room/RoomView';
import type { PhoneComposerOptions, PickFiles } from '../../../../features/room/RoomInput';
import type {
  PhoneMessageActionsProps,
  RoomTimelinePhone,
} from '../../../../features/room/RoomTimeline';
import { PowerLevelsContextProvider, usePowerLevels } from '../../../../hooks/usePowerLevels';
import { useIsDirectRoom, useRoom } from '../../../../hooks/useRoom';
import { useRoomName } from '../../../../hooks/useRoomMeta';
import { getHomePath } from '../../../pathUtils';
import { roomInfoPath, roomThreadPath } from '../data/roomInfo';
import { PhoneRoomHeader } from './PhoneRoomHeader';
import { MessageActionsSheet } from './MessageActionsSheet';
import { AttachSheet } from './AttachSheet';
import { EmojiSheet } from './EmojiSheet';
import { PhoneRoomIntro } from './PhoneRoomIntro';
import {
  threadComposerFocusAtom,
  useThreadParams,
} from '../../../../features/room/thread/useThreadParams';
import * as css from './room.css';

/**
 * Back for pushed phone screens, the same as system back: pop to the entry below, or, on a
 * cold deep link with nothing of the app below, replace this screen with `fallback`
 * (Conversations unless the screen has a parent of its own, such as a thread's room).
 */
export const usePhoneBack = (fallback?: string): (() => void) => {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(() => {
    const first = location.key === 'default' || window.history.state?.idx === 0;
    if (first) navigate(fallback ?? getHomePath(), { replace: true });
    else navigate(-1);
  }, [navigate, location.key, fallback]);
};

const renderMessageActions = (props: PhoneMessageActionsProps) => (
  <MessageActionsSheet {...props} />
);

const renderIntro = (room: Room) => <PhoneRoomIntro room={room} />;

/** The phone timeline: the long-press sheet and the translated day and reply words. */
export const usePhoneTimeline = (): RoomTimelinePhone => {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      renderMessageActions,
      labels: {
        today: t('Phone.room.today'),
        yesterday: t('Phone.room.yesterday'),
        replies: (count: number) => t('Phone.thread.replies', { count }),
        newMessages: t('Phone.room.new_messages'),
        jumpToUnread: t('Phone.room.jump_unread'),
        markAsRead: t('Phone.room.mark_read'),
        jumpToLatest: t('Phone.room.jump_latest'),
        agentCompleted: (agent: string) => t('Phone.agent.completed', { agent }),
      },
      renderIntro,
    }),
    [t]
  );
};

/**
 * The phone composer and the attach sheet it opens. `alsoSendToRoom` labels the thread
 * composer's choice to post the reply in the room too.
 */
export const usePhoneComposer = (
  placeholder: string,
  alsoSendToRoom?: string
): { composer: PhoneComposerOptions; attachSheet: ReactNode } => {
  const { t } = useTranslation();
  const [pick, setPick] = useState<PickFiles>();
  const closeAttach = useCallback(() => setPick(undefined), []);
  const composer = useMemo(
    () => ({
      placeholder,
      labels: {
        emoji: t('Phone.composer.emoji'),
        attach: t('Phone.composer.attach'),
        send: t('Phone.composer.send'),
        alsoSendToRoom,
      },
      // A function in state must be wrapped, or React would call it as an updater.
      onAttach: (picker: PickFiles) => setPick(() => picker),
      EmojiSheet,
    }),
    [placeholder, alsoSendToRoom, t]
  );
  return { composer, attachSheet: <AttachSheet pick={pick} onClose={closeAttach} /> };
};

/** The phone room screen: app bar, Slack-style timeline, and the composer above the keyboard. */
export function PhoneRoom() {
  const { t } = useTranslation();
  const { eventId } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const room = useRoom();
  const direct = useIsDirectRoom();
  const name = useRoomName(room);
  const powerLevels = usePowerLevels(room);
  const back = usePhoneBack();
  const { composer, attachSheet } = usePhoneComposer(
    direct ? t('Phone.room.placeholder_direct', { name }) : t('Phone.room.placeholder', { name })
  );
  const timeline = usePhoneTimeline();

  const openRoomInfo = useCallback(
    () => navigate(roomInfoPath(pathname, eventId), { replace: true }),
    [navigate, pathname, eventId]
  );
  const setThreadFocus = useSetAtom(threadComposerFocusAtom);
  // A tap on a summary pushes the thread screen; back returns to the room. "Reply in thread"
  // comes from the message sheet: it focuses the composer and takes the sheet's history entry,
  // as Room info does, so back still returns to the room.
  const openThread = useCallback(
    (rootId: string, focusComposer = false) => {
      setThreadFocus(focusComposer ? rootId : undefined);
      navigate(roomThreadPath(pathname, eventId, rootId), { replace: focusComposer });
    },
    [navigate, pathname, eventId, setThreadFocus]
  );

  // Desktop thread links (`?thread=$root`) open the phone thread screen instead.
  const { threadId: linkedThread } = useThreadParams();
  useEffect(() => {
    if (linkedThread) navigate(roomThreadPath(pathname, eventId, linkedThread), { replace: true });
  }, [linkedThread, navigate, pathname, eventId]);

  const phone: RoomViewPhone = {
    header: <PhoneRoomHeader onBack={back} onRoomInfo={openRoomInfo} />,
    timeline,
    composer,
    onOpenThread: openThread,
  };

  return (
    <PowerLevelsContextProvider value={powerLevels}>
      <div className={css.screen}>
        <RoomView eventId={eventId} phone={phone} />
      </div>
      {attachSheet}
    </PowerLevelsContextProvider>
  );
}
