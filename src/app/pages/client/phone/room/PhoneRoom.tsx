import React, { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Room } from 'matrix-js-sdk';
import { useSetAtom } from 'jotai';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RoomView, RoomViewPhone } from '../../../../features/room/RoomView';
import type { PhoneComposerOptions } from '../../../../features/room/RoomInput';
import type {
  PhoneMessageActionsProps,
  RoomTimelinePhone,
} from '../../../../features/room/RoomTimeline';
import { PowerLevelsContextProvider, usePowerLevels } from '../../../../hooks/usePowerLevels';
import { useIsDirectRoom, useRoom } from '../../../../hooks/useRoom';
import { useIsNotes } from '../../../../features/notes/useNotes';
import { useRoomName } from '../../../../hooks/useRoomMeta';
import { BottomSheet } from '../chrome';
import { roomInfoPath, roomThreadPath } from '../data/roomInfo';
import { PhoneRoomHeader } from './PhoneRoomHeader';
import { MessageActionsSheet } from './MessageActionsSheet';
import { AttachChoices, AttachSheet } from './AttachSheet';
import { EmojiSheet } from './EmojiSheet';
import { ReactionSheet } from './ReactionSheet';
import { PhoneRoomIntro } from './PhoneRoomIntro';
import { InviteSheet } from './InviteSheet';
import { ForwardSheet } from './ForwardSheet';
import {
  threadComposerFocusAtom,
  useThreadParams,
} from '../../../../features/room/thread/useThreadParams';
import { usePhoneBack } from '../hooks/usePhoneBack';
import * as css from './room.css';

const renderMessageActions = (props: PhoneMessageActionsProps) => (
  <MessageActionsSheet {...props} />
);

/**
 * The phone timeline: the long-press sheet and the translated day and reply words. `onInvite`
 * opens the invite sheet from the room intro; the sheet lives with the screen, since the
 * timeline mounts the intro only while the start of the room is in range.
 */
export const usePhoneTimeline = (onInvite?: () => void): RoomTimelinePhone => {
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
      renderIntro: (room: Room) => <PhoneRoomIntro room={room} onInvite={onInvite} />,
      ReactionSheet,
    }),
    [t, onInvite]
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
  const [choices, setChoices] = useState<AttachChoices>();
  const closeAttach = useCallback(() => setChoices(undefined), []);
  const composer = useMemo<PhoneComposerOptions>(
    () => ({
      placeholder,
      labels: {
        emoji: t('Phone.composer.emoji'),
        attach: t('Phone.composer.attach'),
        send: t('Phone.composer.send'),
        alsoSendToRoom,
      },
      onAttach: (pick, actions, onPoll) => setChoices({ pick, actions, onPoll }),
      Sheet: BottomSheet,
      EmojiSheet,
    }),
    [placeholder, alsoSendToRoom, t]
  );
  return { composer, attachSheet: <AttachSheet choices={choices} onClose={closeAttach} /> };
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
  const notes = useIsNotes(room.roomId);
  const powerLevels = usePowerLevels(room);
  const back = usePhoneBack();
  let placeholder = t('Phone.room.placeholder', { name });
  if (direct) placeholder = t('Phone.room.placeholder_direct', { name });
  if (notes) placeholder = t('SelfChat.placeholder');
  const { composer, attachSheet } = usePhoneComposer(placeholder);
  const [inviteOpen, setInviteOpen] = useState(false);
  const openInvite = useCallback(() => setInviteOpen(true), []);
  const closeInvite = useCallback(() => setInviteOpen(false), []);
  const timeline = usePhoneTimeline(openInvite);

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
      <ForwardSheet />
      <InviteSheet room={room} open={inviteOpen} onClose={closeInvite} />
    </PowerLevelsContextProvider>
  );
}
