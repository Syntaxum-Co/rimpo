/* eslint-disable jsx-a11y/media-has-caption */
import React, { ComponentType, ReactNode, useCallback, useEffect, useRef } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import FocusTrap from 'focus-trap-react';
import {
  Box,
  Button,
  color,
  config,
  Dialog,
  Icon,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Text,
  toRem,
} from 'folds';
import { EventType, RelationType, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../icons';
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
import { CallFace, useCallName } from '../pages/client/phone/call/CallFaces';
import CallSound from '../../../public/sound/call.ogg';
import {
  IncomingCallInfo,
  useCallNotification,
  useIncomingCall,
  useRingEnds,
} from '../hooks/useIncomingCall';
import { useRoomName } from '../hooks/useRoomMeta';
import { mDirectAtom } from '../state/mDirectList';
import { useRoomNavigate } from '../hooks/useRoomNavigate';
import { useLivekitSupport } from '../hooks/useLivekitSupport';
import { CallAvatarAnimation } from '../styles/Animations.css';
import { webRTCSupported } from '../utils/rtc';

export type IncomingCallProps = {
  dm: boolean;
  info: IncomingCallInfo;
  onIgnore: () => void;
  onAnswer: (room: Room, video: boolean) => void;
  onReject: () => void;
};
/** The desktop's dialog for a call that comes in, with the same parts as the phone's screen. */
function IncomingCall({ dm, info, onIgnore, onAnswer, onReject }: IncomingCallProps) {
  const { t } = useTranslation();
  const { room } = info;
  const roomName = useRoomName(room);
  const caller = useCallName(room, info.sender);
  const livekitSupported = useLivekitSupport();
  const rtcSupported = webRTCSupported();
  const audioRef = useRef<HTMLAudioElement>(null);
  const video = info.intent === 'video';
  const ring = info.notificationType === 'ring';

  useEffect(() => {
    if (ring) audioRef.current?.play().catch(() => undefined);
  }, [ring]);

  let problem: string | undefined;
  if (!rtcSupported) problem = t('Pages.call.no_webrtc');
  if (!livekitSupported) problem = t('Phone.call.unsupported');

  return (
    <>
      <Overlay open backdrop={<OverlayBackdrop />}>
        <OverlayCenter>
          <FocusTrap
            focusTrapOptions={{
              initialFocus: false,
              onDeactivate: () => onIgnore(),
              clickOutsideDeactivates: false,
              escapeDeactivates: false,
            }}
          >
            <Dialog style={{ width: toRem(340) }} role="alertdialog" aria-label={caller}>
              <Box
                style={{ padding: config.space.S500, paddingTop: config.space.S700 }}
                direction="Column"
                gap="500"
              >
                <Box direction="Column" gap="300" alignItems="Center">
                  <span className={CallAvatarAnimation} style={{ borderRadius: '50%' }}>
                    <CallFace room={room} userId={info.sender} size={88} />
                  </span>
                  <Box
                    direction="Column"
                    gap="100"
                    alignItems="Center"
                    style={{ maxWidth: '100%' }}
                  >
                    <Text as="h2" size="H3" align="Center" truncate>
                      {caller}
                    </Text>
                    <Text size="T300" priority="400" align="Center">
                      {t(video ? 'Phone.call.incoming_video' : 'Phone.call.incoming_voice')}
                    </Text>
                    {!dm && (
                      <Text size="T300" priority="400" align="Center">
                        {t('Phone.call.incoming_room', { name: roomName })}
                      </Text>
                    )}
                  </Box>
                </Box>
                {problem && (
                  <Text size="T300" align="Center" style={{ color: color.Critical.Main }}>
                    {problem}
                  </Text>
                )}
                <Box gap="200">
                  <Button
                    style={{ flex: '1 1 0' }}
                    variant="Critical"
                    fill="Soft"
                    size="400"
                    radii="300"
                    onClick={dm ? onReject : onIgnore}
                    before={<Icon size="100" src={Icons.PhoneDown} />}
                  >
                    <Text as="span" size="B400">
                      {t(dm ? 'Phone.call.decline' : 'Phone.call.ignore')}
                    </Text>
                  </Button>
                  <Button
                    style={{ flex: '1 1 0' }}
                    variant="Primary"
                    size="400"
                    radii="300"
                    onClick={() => onAnswer(room, video)}
                    before={<Icon size="100" src={video ? Icons.VideoCamera : Icons.Phone} />}
                    disabled={!!problem}
                  >
                    <Text as="span" size="B400">
                      {t('Phone.call.accept')}
                    </Text>
                  </Button>
                </Box>
              </Box>
            </Dialog>
          </FocusTrap>
        </OverlayCenter>
      </Overlay>
      <audio ref={audioRef} loop style={{ display: 'none' }}>
        <source src={CallSound} type="audio/ogg" />
      </audio>
    </>
  );
}

/** Remounted for each call, so that each has its own clock and notification. */
function RingWatch({ info, onEnd }: { info: IncomingCallInfo; onEnd: () => void }) {
  useRingEnds(info, onEnd);
  useCallNotification(info);
  return null;
}

type IncomingCallListenerProps = {
  callEmbed?: CallEmbed;
  joined?: boolean;
  Presenter?: ComponentType<IncomingCallProps>;
};
function IncomingCallListener({
  callEmbed,
  joined,
  Presenter = IncomingCall,
}: IncomingCallListenerProps) {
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
      <Presenter
        dm={dm}
        info={callInfo}
        onIgnore={endCall}
        onAnswer={handleAnswer}
        onReject={handleReject}
      />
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
  /** Phones: shows an incoming call on their own screen instead of the desktop dialog. */
  IncomingPresenter?: ComponentType<IncomingCallProps>;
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
