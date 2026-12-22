/** What the voice recorder shows, and how it moves from one state to the next. */

export type Recording = {
  blob: Blob;
  durationMs: number;
  waveform?: number[];
};

/** Why there is no recording: no permission, no microphone, one in use, no support, a fault. */
export type VoiceProblem = 'denied' | 'no-microphone' | 'busy' | 'unsupported' | 'broken';

/** Why a recording stopped by itself. */
export type StopCause = 'limit' | 'interrupted';

export type VoiceState =
  | { phase: 'idle' }
  | { phase: 'problem'; problem: VoiceProblem }
  /** Waiting for the microphone (and, the first time, for the permission). */
  | { phase: 'opening'; held: boolean }
  /** `held`: a finger is on the button, and lifting it sends. */
  | { phase: 'recording'; held: boolean }
  /** Stopped or paused: listen back, go on (`canResume`), send or discard. */
  | { phase: 'review'; recording: Recording; canResume: boolean; cause?: StopCause }
  | { phase: 'sending'; recording?: Recording; progress: number }
  /** The upload failed; the recording is kept for another try. */
  | { phase: 'failed'; recording: Recording; tooLarge: boolean };

export type VoiceEvent =
  | { type: 'start'; held: boolean }
  | { type: 'opened' }
  | { type: 'problem'; problem: VoiceProblem }
  | { type: 'lock' }
  | { type: 'review'; recording: Recording; canResume: boolean; cause?: StopCause }
  | { type: 'resume' }
  | { type: 'send'; recording?: Recording }
  | { type: 'progress'; progress: number }
  | { type: 'sent' }
  | { type: 'failed'; recording: Recording; tooLarge: boolean }
  | { type: 'discard' };

export const IDLE: VoiceState = { phase: 'idle' };

export const MAX_RECORDING_MS = 15 * 60 * 1000;
/** From here on the clock counts down to the limit. */
export const COUNTDOWN_MS = 30 * 1000;

/** The next state; an event that does not fit the current one changes nothing. */
export const voiceReducer = (state: VoiceState, event: VoiceEvent): VoiceState => {
  switch (event.type) {
    case 'start':
      return state.phase === 'idle' || state.phase === 'problem'
        ? { phase: 'opening', held: event.held }
        : state;
    case 'opened':
      return state.phase === 'opening' ? { phase: 'recording', held: state.held } : state;
    case 'problem':
      return state.phase === 'idle' ? state : { phase: 'problem', problem: event.problem };
    case 'lock':
      return (state.phase === 'opening' || state.phase === 'recording') && state.held
        ? { ...state, held: false }
        : state;
    case 'review':
      return state.phase === 'recording' || state.phase === 'review' || state.phase === 'sending'
        ? {
            phase: 'review',
            recording: event.recording,
            canResume: event.canResume,
            cause: event.cause,
          }
        : state;
    case 'resume':
      return state.phase === 'review' && state.canResume
        ? { phase: 'recording', held: false }
        : state;
    case 'send':
      return state.phase === 'recording' || state.phase === 'review' || state.phase === 'failed'
        ? { phase: 'sending', recording: event.recording, progress: 0 }
        : state;
    case 'progress':
      return state.phase === 'sending' ? { ...state, progress: event.progress } : state;
    case 'sent':
      return state.phase === 'sending' ? IDLE : state;
    case 'failed':
      return state.phase === 'sending'
        ? { phase: 'failed', recording: event.recording, tooLarge: event.tooLarge }
        : state;
    case 'discard':
      return IDLE;
    default:
      return state;
  }
};

/** A press shorter than this is a tap: the recording goes on without the finger. */
export const TAP_MS = 500;
/** How far a finger slides to discard (to the left) or to lock (up). */
export const CANCEL_SLIDE = 96;
export const LOCK_SLIDE = 72;

export type SlideResult = 'cancel' | 'lock' | undefined;

/** What a slide from the button does. The longer direction wins. */
export const slideResult = (dx: number, dy: number): SlideResult => {
  const aside = -dx;
  const up = -dy;
  if (aside >= CANCEL_SLIDE && aside >= up) return 'cancel';
  if (up >= LOCK_SLIDE && up > aside) return 'lock';
  return undefined;
};

/**
 * What lifting the finger does: send, or go on recording hands-free after a tap. A press that
 * ended before the microphone opened (the permission prompt took the touch) also goes on, so
 * the first message is not lost.
 */
export const releaseResult = (state: VoiceState, recordedMs: number): 'send' | 'lock' =>
  state.phase === 'recording' && recordedMs >= TAP_MS ? 'send' : 'lock';
