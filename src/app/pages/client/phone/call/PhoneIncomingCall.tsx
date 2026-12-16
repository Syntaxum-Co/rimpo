/* eslint-disable jsx-a11y/media-has-caption */
import React, { useCallback, useEffect, useRef } from 'react';
import { useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { IncomingCallProps } from '../../../../components/CallEmbedProvider';
import { useCallMembersChange, useCallSession } from '../../../../hooks/useCall';
import { useLivekitSupport } from '../../../../hooks/useLivekitSupport';
import { useRoomName } from '../../../../hooks/useRoomMeta';
import { webRTCSupported } from '../../../../utils/rtc';
import { CallAvatarAnimation } from '../../../../styles/Animations.css';
import { setSystemBars } from '../../../../plugins/android/ui';
import CallSound from '../../../../../../public/sound/call.ogg';
import { useBackLayer } from '../chrome';
import { CallFace, useCallName } from './CallFaces';
import { CallControlButton } from './PhoneCallScreen';
import { phoneCallOpenAtom, phoneRingingAtom } from './useRoomCall';
import * as css from './call.css';

const PETROL = '#182C38';

/**
 * An incoming call. A ring (direct calls) takes a screen of its own with Decline and Accept; a
 * call starting in a room shows as a card at the top with Ignore and Join.
 */
export function PhoneIncomingCall({ dm, info, onIgnore, onAnswer, onReject }: IncomingCallProps) {
  const { t } = useTranslation();
  const { room } = info;
  const roomName = useRoomName(room);
  const caller = useCallName(room, info.sender);
  const setOpen = useSetAtom(phoneCallOpenAtom);
  const canAnswer = useLivekitSupport() && webRTCSupported();
  const video = info.intent === 'video';
  const ring = info.notificationType === 'ring';
  const audioRef = useRef<HTMLAudioElement>(null);
  const setRinging = useSetAtom(phoneRingingAtom);
  useBackLayer(true, onIgnore);

  // Everyone left before it was answered.
  useCallMembersChange(
    useCallSession(room),
    useCallback((members) => members.length === 0 && onIgnore(), [onIgnore])
  );

  useEffect(() => {
    if (ring) audioRef.current?.play().catch(() => undefined);
  }, [ring]);

  // The ringing screen paints the system bars; the shell paints them back once it is gone.
  useEffect(() => {
    if (!ring) return undefined;
    setRinging(true);
    setSystemBars({
      navColor: PETROL,
      navLightIcons: true,
      statusColor: PETROL,
      statusLightIcons: true,
    });
    return () => setRinging(false);
  }, [ring, setRinging]);

  const decline = () => (dm ? onReject(room, info.refEventId) : onIgnore());
  const accept = () => {
    onAnswer(room, video);
    setOpen(true);
  };

  if (!ring) {
    return (
      <div className={css.notice} role="alertdialog" aria-label={caller} data-incoming-call>
        <CallFace room={room} userId={info.sender} size={40} className={css.noticeFace} />
        <span className={css.noticeText}>
          <span className={css.noticeTitle}>{t('Phone.call.started', { name: caller })}</span>
          <span className={css.noticeSub}>{roomName}</span>
        </span>
        <button type="button" className={css.noticeIgnore} onClick={onIgnore}>
          {t('Phone.call.ignore')}
        </button>
        <button type="button" className={css.pillButton} disabled={!canAnswer} onClick={accept}>
          {t('Phone.call.join')}
        </button>
      </div>
    );
  }

  return (
    <div className={css.incoming} role="alertdialog" aria-label={caller} data-incoming-call>
      <div className={css.incomingTop}>
        <span className={css.incomingLabel}>
          {t(video ? 'Phone.call.incoming_video' : 'Phone.call.incoming_voice')}
        </span>
        <span className={CallAvatarAnimation} style={{ borderRadius: '50%' }}>
          <CallFace room={room} userId={info.sender} size={112} className={css.personFace} />
        </span>
        <span className={css.incomingName}>{caller}</span>
        {!dm && (
          <span className={css.incomingLabel}>
            {t('Phone.call.incoming_room', { name: roomName })}
          </span>
        )}
        {!canAnswer && <span className={css.incomingWarn}>{t('Phone.call.unsupported')}</span>}
      </div>
      <div className={css.incomingActions}>
        <CallControlButton
          icon={Icons.PhoneDown}
          label={dm ? t('Phone.call.decline') : t('Phone.call.ignore')}
          caption={dm ? t('Phone.call.decline') : t('Phone.call.ignore')}
          tone="leave"
          onClick={decline}
        />
        <CallControlButton
          icon={video ? Icons.VideoCamera : Icons.Phone}
          label={t('Phone.call.accept')}
          caption={t('Phone.call.accept')}
          tone="accept"
          disabled={!canAnswer}
          onClick={accept}
        />
      </div>
      <audio ref={audioRef} loop style={{ display: 'none' }}>
        <source src={CallSound} type="audio/ogg" />
      </audio>
    </div>
  );
}
