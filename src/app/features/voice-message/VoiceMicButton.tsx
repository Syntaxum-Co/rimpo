import React, { PointerEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, IconButton, Text, Tooltip, TooltipProvider } from 'folds';
import classNames from 'classnames';
import { Icons } from '../../icons';
import { IconLift, PopIn } from '../../styles/Motion.css';
import type { VoiceMessageControls } from './useVoiceMessage';
import { releaseResult, slideResult } from './voiceState';
import * as css from './voice.css';

/** Desktop: a click starts the recording; the bar has the rest. */
function DesktopMicButton({ voice }: { voice: VoiceMessageControls }) {
  const { t } = useTranslation();
  const label = t('Voice.record');
  return (
    <TooltipProvider
      position="Top"
      offset={4}
      tooltip={
        <Tooltip>
          <Text size="T200">{label}</Text>
        </Tooltip>
      }
    >
      {(ref) => (
        <IconButton
          ref={ref}
          aria-label={label}
          className={IconLift}
          onClick={() => voice.start(false)}
          variant="SurfaceVariant"
          size="300"
          radii="300"
          data-voice-mic
        >
          <Icon src={Icons.Mic} />
        </IconButton>
      )}
    </TooltipProvider>
  );
}

/**
 * Phones: hold to record and lift to send, slide left to discard, slide up to lock. A tap (or a
 * screen reader's click) starts a recording that goes on until Send or Cancel.
 */
function PhoneMicButton({ voice }: { voice: VoiceMessageControls }) {
  const { t } = useTranslation();
  const { state, controller, start, send, discard } = voice;
  const gesture = useRef<{ x: number; y: number }>();
  const pressed = useRef(false);
  const held = (state.phase === 'opening' || state.phase === 'recording') && state.held;

  const slide = (element: HTMLElement, dx: number, dy: number) => {
    const host = element.parentElement;
    host?.style.setProperty('--voice-slide-x', `${Math.min(0, dx)}px`);
    host?.style.setProperty('--voice-slide-y', `${Math.min(0, dy)}px`);
  };
  const end = (event: PointerEvent<HTMLElement>) => {
    const active = gesture.current !== undefined;
    gesture.current = undefined;
    slide(event.currentTarget, 0, 0);
    return active;
  };

  return (
    <button
      type="button"
      className={classNames(css.PhoneMic, PopIn)}
      aria-label={t('Voice.record')}
      data-voice-mic
      data-held={held ? '' : undefined}
      data-covered={!held && state.phase !== 'idle' ? '' : undefined}
      // The field keeps focus, so an open keyboard does not move the button under the finger.
      onMouseDown={(event) => event.preventDefault()}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pressed.current = true;
        gesture.current = { x: event.clientX, y: event.clientY };
        start(true);
      }}
      onPointerMove={(event) => {
        if (!gesture.current) return;
        const dx = event.clientX - gesture.current.x;
        const dy = event.clientY - gesture.current.y;
        const result = slideResult(dx, dy);
        if (!result) {
          slide(event.currentTarget, dx, dy);
          return;
        }
        end(event);
        if (result === 'cancel') discard();
        else controller.lock();
      }}
      onPointerUp={(event) => {
        if (!end(event)) return;
        if (releaseResult(controller.getState(), controller.elapsedMs()) === 'send') send();
        else controller.lock();
      }}
      // The permission prompt or a system gesture took the touch: go on without the finger.
      onPointerCancel={(event) => {
        if (end(event)) controller.lock();
      }}
      onClick={() => {
        if (!pressed.current) start(false);
        pressed.current = false;
      }}
    >
      <Icon src={Icons.Mic} size="400" filled={held} />
    </button>
  );
}

export function VoiceMicButton({ voice }: { voice: VoiceMessageControls }) {
  return voice.phone ? <PhoneMicButton voice={voice} /> : <DesktopMicButton voice={voice} />;
}
