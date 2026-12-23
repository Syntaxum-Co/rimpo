import React, { ComponentType, ReactNode, Suspense, useCallback, useEffect, useRef } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { EventType, RelationType, Room } from 'matrix-js-sdk';
import {
  CallEmbedContextProvider,
  CallEmbedRefContextProvider,
  useCallHangupEvent,
  useCallJoined,
  useCallThemeSync,
  useCallMemberSoundSync,
  useCallStart,
} from '../hooks/useCallEmbed';
import {
  callChatAtom,
  callEmbedAtom,
  callStageVisibleAtom,
  phoneCallOpenAtom,
} from '../state/callEmbed';
import { CallEmbed } from '../plugins/call';
import { useSelectedRoom } from '../hooks/router/useSelectedRoom';
import { ScreenSize, useScreenSizeContext } from '../hooks/useScreenSize';
import { useMatrixClient } from '../hooks/useMatrixClient';
import {
  IncomingCallInfo,
  useCallNotification,
  useIncomingCall,
  useRingEnds,
} from '../hooks/useIncomingCall';
import { mDirectAtom } from '../state/mDirectList';
import { useRoomNavigate } from '../hooks/useRoomNavigate';
import { useLivekitSupport } from '../hooks/useLivekitSupport';
import { webRTCSupported } from '../utils/rtc';

export type IncomingCallProps = {
  dm: boolean;
  info: IncomingCallInfo;
  onIgnore: () => void;
  onAnswer: (room: Room, video: boolean) => void;
  onReject: () => void;
};

/** Remounted for each call, so that each has its own clock and notification. */
function RingWatch({ info, onEnd }: { info: IncomingCallInfo; onEnd: () => void }) {
  useRingEnds(info, onEnd);
  useCallNotification(info);
  return null;
}

type IncomingCallListenerProps = {
  callEmbed?: CallEmbed;
  joined?: boolean;
  Presenter: ComponentType<IncomingCallProps>;
};
function IncomingCallListener({ callEmbed, joined, Presenter }: IncomingCallListenerProps) {
  const mx = useMatrixClient();
  const directs = useAtomValue(mDirectAtom);
  const { navigateRoom } = useRoomNavigate();

  const [callInfo, endCall] = useIncomingCall();
  const dm = callInfo ? directs.has(callInfo.room.roomId) : false;
  const startCall = useCallStart(dm);
  const openPhoneCall = useSetAtom(phoneCallOpenAtom);

  const handleReject = useCallback(() => {
    if (callInfo) {
      mx.sendEvent(callInfo.room.roomId, EventType.RTCDecline, {
        'm.relates_to': { rel_type: RelationType.Reference, event_id: callInfo.eventId },
      });
    }
    endCall();
  }, [mx, callInfo, endCall]);

  const handleAnswer = useCallback(
    (room: Room, video: boolean) => {
      startCall(room, { microphone: true, video, sound: true });
      openPhoneCall(true);
      endCall();
      navigateRoom(room.roomId);
    },
    [startCall, openPhoneCall, endCall, navigateRoom]
  );

  // Accepted on the phone's own call screen. Where this server has no calls, ours says so.
  const canAnswer = useLivekitSupport() && webRTCSupported();
  const answered = !!callInfo?.answered && canAnswer && !callEmbed;
  useEffect(() => {
    if (callInfo && answered) handleAnswer(callInfo.room, callInfo.intent === 'video');
  }, [callInfo, answered, handleAnswer]);

  if (!callInfo || answered || joined || callEmbed?.roomId === callInfo.room.roomId) return null;
  return (
    <>
      <RingWatch key={callInfo.eventId} info={callInfo} onEnd={endCall} />
      <Suspense fallback={null}>
        <Presenter
          dm={dm}
          info={callInfo}
          onIgnore={endCall}
          onAnswer={handleAnswer}
          onReject={handleReject}
        />
      </Suspense>
    </>
  );
}

function CallUtils({ embed }: { embed: CallEmbed }) {
  const setCallEmbed = useSetAtom(callEmbedAtom);

  useCallMemberSoundSync(embed);
  useCallThemeSync(embed);
  useCallHangupEvent(
    embed,
    useCallback(() => {
      setCallEmbed(undefined);
    }, [setCallEmbed])
  );

  return null;
}

type CallEmbedProviderProps = {
  children?: ReactNode;
  /** Shows an incoming call: the phone's own screen or the desktop's dialog. */
  IncomingPresenter: ComponentType<IncomingCallProps>;
};
export function CallEmbedProvider({ children, IncomingPresenter }: CallEmbedProviderProps) {
  const callEmbed = useAtomValue(callEmbedAtom);
  const callEmbedRef = useRef<HTMLDivElement>(null);
  const joined = useCallJoined(callEmbed);

  const selectedRoom = useSelectedRoom();
  const chat = useAtomValue(callChatAtom);
  const screenSize = useScreenSizeContext();

  const chatOnlyView = chat && screenSize !== ScreenSize.Desktop;
  // Phones show the call on a screen of its own, which places the embed over its stage.
  const phone = screenSize === ScreenSize.Mobile;
  const phoneStage = useAtomValue(callStageVisibleAtom);

  const callVisible = phone
    ? callEmbed && joined && phoneStage
    : callEmbed && selectedRoom === callEmbed.roomId && joined && !chatOnlyView;

  return (
    <CallEmbedContextProvider value={callEmbed}>
      {callEmbed && <CallUtils embed={callEmbed} />}
      <CallEmbedRefContextProvider value={callEmbedRef}>
        <IncomingCallListener callEmbed={callEmbed} joined={joined} Presenter={IncomingPresenter} />
        {children}
      </CallEmbedRefContextProvider>
      <div
        data-call-embed-container
        style={{
          visibility: callVisible ? undefined : 'hidden',
          // Above the phone call screen (350), below sheets (400).
          zIndex: phone ? 351 : undefined,
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '50%',
        }}
        ref={callEmbedRef}
      />
    </CallEmbedContextProvider>
  );
}
