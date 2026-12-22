import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Room } from 'matrix-js-sdk';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { haptic } from '../../plugins/android/ui';
import { openMicRecorder } from './micRecorder';
import { pausePlayback } from './playback';
import { voiceSender } from './sendVoice';
import type { VoiceTarget } from './voiceContent';
import { VoiceController } from './voiceController';
import type { VoiceState } from './voiceState';

type AndroidWindow = Window & { rimpoAppForeground?: boolean };

const inBackground = (): boolean =>
  // Android's WebView stays "visible" behind other apps; the activity says when it is in front.
  (window as AndroidWindow).rimpoAppForeground === false;

// By composer (room or thread), so an unsent recording is still there on the way back.
const controllers = new Map<string, VoiceController>();
const controllerFor = (draftKey: string): VoiceController => {
  const known = controllers.get(draftKey);
  if (known) return known;
  const created = new VoiceController({ openRecorder: openMicRecorder, inBackground });
  controllers.set(draftKey, created);
  return created;
};

type VoiceMessageOptions = {
  room: Room;
  draftKey: string;
  /** Phones: 48 dp controls, hold to record, and haptics. */
  phone: boolean;
  /** Where the message goes, read when it is sent. */
  getTarget: () => VoiceTarget;
  /** The message is in the timeline: the reply it answered is done. */
  onSent: () => void;
};

export type VoiceMessageControls = {
  state: VoiceState;
  controller: VoiceController;
  room: Room;
  phone: boolean;
  /** Who the composer is replying to. */
  replyTo?: string;
  start: (held: boolean) => void;
  send: () => void;
  discard: () => void;
};

/** The voice message of one composer, for its microphone button and its recording bar. */
export const useVoiceMessage = ({
  room,
  draftKey,
  phone,
  getTarget,
  onSent,
}: VoiceMessageOptions): VoiceMessageControls => {
  const mx = useMatrixClient();
  const controller = useMemo(() => controllerFor(draftKey), [draftKey]);
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const latest = useRef({ getTarget, onSent });
  latest.current = { getTarget, onSent };

  useEffect(() => () => controller.leave(), [controller]);

  const start = useCallback(
    (held: boolean) => {
      pausePlayback();
      if (phone) haptic('tick');
      controller.start(held);
    },
    [controller, phone]
  );
  const send = useCallback(() => {
    pausePlayback();
    if (phone) haptic('confirm');
    // Taken now: the person may be in another room when the upload ends.
    const { getTarget: target, onSent: done } = latest.current;
    controller.send(voiceSender(mx, room, target())).then((sent) => {
      if (sent) done();
    });
  }, [controller, mx, room, phone]);
  const discard = useCallback(() => {
    pausePlayback();
    if (phone) haptic('tick');
    controller.discard();
  }, [controller, phone]);

  const replyTo = state.phase === 'idle' ? undefined : getTarget().replyDraft?.userId;
  return { state, controller, room, phone, replyTo, start, send, discard };
};
