/* eslint-disable jsx-a11y/media-has-caption */
import React, { useEffect, useRef } from 'react';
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
import { useTranslation } from 'react-i18next';
import { Icons } from '../icons';
import type { IncomingCallProps } from './CallEmbedProvider';
import { CallFace, useCallName } from '../pages/client/phone/call/CallFaces';
import CallSound from '../../../public/sound/call.ogg';
import { useRoomName } from '../hooks/useRoomMeta';
import { useLivekitSupport } from '../hooks/useLivekitSupport';
import { CallAvatarAnimation } from '../styles/Animations.css';
import { webRTCSupported } from '../utils/rtc';

/** The desktop's dialog for a call that comes in, with the same parts as the phone's screen. */
export function IncomingCallDialog({ dm, info, onIgnore, onAnswer, onReject }: IncomingCallProps) {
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
