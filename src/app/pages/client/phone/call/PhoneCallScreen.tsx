import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useAtom, useSetAtom } from 'jotai';
import { Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { CallEmbed, useCallControlState } from '../../../../plugins/call';
import { useCallEmbedPlacementSync, useCallEmbedRef } from '../../../../hooks/useCallEmbed';
import { useCallMembers, useCallSession } from '../../../../hooks/useCall';
import { useCallSpeakers } from '../../../../hooks/useCallSpeakers';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useRoomName } from '../../../../hooks/useRoomMeta';
import { callEmbedAtom, callStageVisibleAtom } from '../../../../state/callEmbed';
import { setSystemBars } from '../../../../plugins/android/ui';
import { useBackLayer } from '../chrome';
import { showsVideo } from '../data/call';
import { CallFace, useCallName } from './CallFaces';
import { callPeople, formatElapsed, phoneCallOpenAtom, useElapsed } from './useRoomCall';
import { useCallSince } from './useCallSince';
import * as css from './call.css';

const PETROL = '#182C38';

/** Leaves the call; drops it at once if the call never connected and can't answer. */
export const useLeaveCall = (embed: CallEmbed, joined: boolean) => {
  const setCallEmbed = useSetAtom(callEmbedAtom);
  return useCallback(() => {
    if (!joined) {
      setCallEmbed(undefined);
      return;
    }
    embed.hangup().catch(() => setCallEmbed(undefined));
  }, [embed, joined, setCallEmbed]);
};

/**
 * The call's own video, placed over this stage. The embed lives in a fixed container at the
 * root, so it follows this element's box on screen while the stage is shown.
 */
function VideoStage({ embed }: { embed: CallEmbed }) {
  const ref = useRef<HTMLDivElement>(null);
  const embedRef = useCallEmbedRef();
  const setVisible = useSetAtom(callStageVisibleAtom);

  useCallEmbedPlacementSync(ref);

  // The stage sits on the dark call screen whatever the app's theme.
  useEffect(() => {
    embed.setTheme('dark');
  }, [embed]);

  // Rounded like the stage it covers.
  useLayoutEffect(() => {
    const stage = ref.current;
    if (embedRef.current && stage) {
      embedRef.current.style.borderRadius = getComputedStyle(stage).borderRadius;
      embedRef.current.style.overflow = 'hidden';
    }
    setVisible(true);
    const embedEl = embedRef.current;
    return () => {
      setVisible(false);
      if (embedEl) {
        embedEl.style.borderRadius = '';
        embedEl.style.overflow = '';
      }
    };
  }, [setVisible, embedRef]);

  return <div ref={ref} className={css.videoStage} data-call-stage />;
}

type ControlProps = {
  icon: IconSrc;
  label: string;
  caption: string;
  pressed?: boolean;
  tone?: keyof typeof css.controlTone;
  disabled?: boolean;
  onClick: () => void;
};

/** A round call control with its caption under it. */
export function CallControlButton({
  icon,
  label,
  caption,
  pressed,
  tone,
  disabled,
  onClick,
}: ControlProps) {
  return (
    <span className={css.control}>
      <button
        type="button"
        className={tone ? `${css.controlButton} ${css.controlTone[tone]}` : css.controlButton}
        aria-label={label}
        aria-pressed={pressed}
        disabled={disabled}
        onClick={onClick}
      >
        <Icon size="400" src={icon} filled />
      </button>
      <span aria-hidden>{caption}</span>
    </span>
  );
}

function Person({
  embed,
  userId,
  speaking,
  muted,
}: {
  embed: CallEmbed;
  userId: string;
  speaking: boolean;
  muted: boolean;
}) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const name = useCallName(embed.room, userId);
  const own = userId === mx.getSafeUserId();
  return (
    <div className={css.person} data-call-person={userId} data-speaking={speaking || undefined}>
      <CallFace
        room={embed.room}
        userId={userId}
        size={88}
        className={speaking ? `${css.personFace} ${css.speaking}` : css.personFace}
      />
      <span className={css.personName}>
        {own ? t('Phone.call.you') : name}
        {muted && (
          <>
            {' '}
            <Icon size="50" src={Icons.MicMute} aria-label={t('Phone.call.muted')} />
          </>
        )}
      </span>
    </div>
  );
}

/** The call on a screen of its own: who is in it, their video when there is some, controls. */
function CallScreen({ embed, joined }: { embed: CallEmbed; joined: boolean }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const setOpen = useSetAtom(phoneCallOpenAtom);
  const name = useRoomName(embed.room);
  const members = useCallMembers(useCallSession(embed.room));
  const people = callPeople(members);
  const control = useCallControlState(embed.control);
  const speakers = useCallSpeakers(embed);
  const elapsed = useElapsed(useCallSince(embed));
  const leave = useLeaveCall(embed, joined);
  const minimize = useCallback(() => setOpen(false), [setOpen]);
  useBackLayer(true, minimize);

  useEffect(() => {
    setSystemBars({
      navColor: PETROL,
      navLightIcons: true,
      statusColor: PETROL,
      statusLightIcons: true,
    });
  }, []);

  const video = joined && showsVideo(control.video, members);
  const ownId = mx.getSafeUserId();
  // The user is in their own call from the start, before the server lists them.
  const shown = people.includes(ownId) ? people : [ownId, ...people];

  const status =
    joined && elapsed !== undefined
      ? `${t('Phone.call.people', { count: Math.max(people.length, 1) })} · ${formatElapsed(
          elapsed
        )}`
      : t('Phone.call.connecting');

  return (
    <div className={css.callScreen} role="dialog" aria-label={name} data-call-screen>
      <div className={css.callHeader}>
        <button
          type="button"
          className={css.roundIcon}
          aria-label={t('Phone.call.minimize')}
          onClick={minimize}
        >
          <Icon size="400" src={Icons.ChevronBottom} />
        </button>
        <span className={css.callTitle}>
          <span className={css.callName}>{name}</span>
          <span className={css.callSub} data-call-status>
            {status}
          </span>
        </span>
      </div>
      <div className={css.stage}>
        {video ? (
          <VideoStage embed={embed} />
        ) : (
          <div className={css.people}>
            {shown.map((userId) => (
              <Person
                key={userId}
                embed={embed}
                userId={userId}
                speaking={speakers.has(userId)}
                muted={userId === ownId && !control.microphone}
              />
            ))}
          </div>
        )}
      </div>
      <div className={css.controls}>
        <CallControlButton
          icon={control.microphone ? Icons.Mic : Icons.MicMute}
          label={control.microphone ? t('Phone.call.mute') : t('Phone.call.unmute')}
          caption={t('Phone.call.mic')}
          pressed={control.microphone}
          disabled={!joined}
          onClick={() => embed.control.toggleMicrophone()}
        />
        <CallControlButton
          icon={control.video ? Icons.VideoCamera : Icons.VideoCameraMute}
          label={control.video ? t('Phone.call.camera_off') : t('Phone.call.camera_on')}
          caption={t('Phone.call.camera')}
          pressed={control.video}
          disabled={!joined}
          onClick={() => embed.control.toggleVideo()}
        />
        <CallControlButton
          icon={control.sound ? Icons.VolumeHigh : Icons.VolumeMute}
          label={control.sound ? t('Phone.call.speaker_off') : t('Phone.call.speaker_on')}
          caption={t('Phone.call.sound')}
          pressed={control.sound}
          disabled={!joined}
          onClick={() => embed.control.toggleSound()}
        />
        <CallControlButton
          icon={Icons.PhoneDown}
          label={t('Phone.call.leave')}
          caption={t('Phone.call.leave')}
          tone="leave"
          onClick={leave}
        />
      </div>
    </div>
  );
}

/** Minimized call: a bar above the screen with who, how long, a mic toggle, tap to reopen. */
export function CallBar({ embed, joined }: { embed: CallEmbed; joined: boolean }) {
  const { t } = useTranslation();
  const setOpen = useSetAtom(phoneCallOpenAtom);
  const name = useRoomName(embed.room);
  const people = callPeople(useCallMembers(useCallSession(embed.room)));
  const control = useCallControlState(embed.control);
  const elapsed = useElapsed(useCallSince(embed));
  const time =
    joined && elapsed !== undefined ? formatElapsed(elapsed) : t('Phone.call.connecting');
  return (
    <div className={css.callBar} data-call-bar>
      <button
        type="button"
        className={css.callBarRow}
        aria-label={t('Phone.call.return', { name })}
        onClick={() => setOpen(true)}
      >
        <span className={css.faces} aria-hidden>
          {people.slice(0, 3).map((userId) => (
            <CallFace key={userId} room={embed.room} userId={userId} size={24} />
          ))}
        </span>
        <span className={css.callBarText}>
          {name} · {time}
        </span>
      </button>
      <button
        type="button"
        className={css.roundIcon}
        aria-label={control.microphone ? t('Phone.call.mute') : t('Phone.call.unmute')}
        aria-pressed={control.microphone}
        disabled={!joined}
        onClick={() => embed.control.toggleMicrophone()}
      >
        <Icon size="200" src={control.microphone ? Icons.Mic : Icons.MicMute} filled />
      </button>
    </div>
  );
}

/** The phone's call screen, shown over every screen while open; closes with the call. */
export function PhoneCallScreen({ embed, joined }: { embed?: CallEmbed; joined: boolean }) {
  const [open, setOpen] = useAtom(phoneCallOpenAtom);
  useEffect(() => {
    if (!embed) setOpen(false);
  }, [embed, setOpen]);
  if (!embed || !open) return null;
  return <CallScreen embed={embed} joined={joined} />;
}
