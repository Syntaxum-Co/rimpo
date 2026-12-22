import type { MicRecorder } from './micRecorder';
import { problemOf } from './micRecorder';
import {
  IDLE,
  MAX_RECORDING_MS,
  Recording,
  StopCause,
  VoiceEvent,
  VoiceState,
  voiceReducer,
} from './voiceState';

/** Uploads and sends a recording; rejects when it did not leave, so it can be tried again. */
export type SendRecording = (
  recording: Recording,
  onProgress: (progress: number) => void,
  signal: AbortSignal
) => Promise<void>;

type Dependencies = {
  openRecorder: (onEnded: () => void) => Promise<MicRecorder>;
  /** The app went to the background, where Android gives the microphone only silence. */
  inBackground: () => boolean;
};

const WATCH_MS = 200;

const isTooLarge = (error: unknown): boolean =>
  (error as { errcode?: unknown } | undefined)?.errcode === 'M_TOO_LARGE';

/**
 * One composer's voice message: the recorder, its state and the microphone. It lives outside
 * React, so leaving the room stops the microphone but keeps an unsent recording for the way
 * back, and an upload goes on.
 */
export class VoiceController {
  private state: VoiceState = IDLE;

  private listeners = new Set<() => void>();

  private recorder: MicRecorder | undefined;

  /** Changes on every start and discard, so late answers of the previous one are dropped. */
  private session = 0;

  private stopping = false;

  private watch: ReturnType<typeof setInterval> | undefined;

  private upload: AbortController | undefined;

  private readonly deps: Dependencies;

  constructor(deps: Dependencies) {
    this.deps = deps;
  }

  getState = (): VoiceState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  get levels(): readonly number[] {
    return this.recorder?.levels ?? [];
  }

  elapsedMs = (): number => this.recorder?.elapsedMs() ?? 0;

  start = async (held: boolean): Promise<void> => {
    const before = this.state;
    this.dispatch({ type: 'start', held });
    if (this.state === before) return;
    this.session += 1;
    const { session } = this;
    try {
      const recorder = await this.deps.openRecorder(() => this.finish('interrupted'));
      if (session !== this.session) {
        recorder.discard();
        return;
      }
      this.recorder = recorder;
      this.dispatch({ type: 'opened' });
      this.watch = setInterval(this.check, WATCH_MS);
    } catch (error) {
      if (session !== this.session) return;
      this.letGo();
      this.dispatch({ type: 'problem', problem: problemOf(error) });
    }
  };

  /** Lets the finger go: the recording continues until Send or Cancel. */
  lock = (): void => this.dispatch({ type: 'lock' });

  pause = (): Promise<void> =>
    this.whileStopping(async (recorder) => {
      const recording = await recorder.pause();
      // The recording may have ended meanwhile (the microphone was unplugged).
      return { type: 'review', recording, canResume: this.recorder === recorder };
    });

  resume = (): void => {
    if (this.stopping || this.state.phase !== 'review' || !this.state.canResume) return;
    this.recorder?.resume();
    this.dispatch({ type: 'resume' });
  };

  /** Drops the recording and lets go of the microphone, whatever is going on. */
  discard = (): void => {
    this.session += 1;
    this.stopping = false;
    this.upload?.abort();
    this.upload = undefined;
    this.recorder?.discard();
    this.letGo();
    this.dispatch({ type: 'discard' });
  };

  send = async (deliver: SendRecording): Promise<boolean> => {
    const { state } = this;
    if (this.stopping) return false;
    if (state.phase !== 'recording' && state.phase !== 'review' && state.phase !== 'failed') {
      return false;
    }
    const { session } = this;
    let recording = state.phase === 'recording' ? undefined : state.recording;
    this.dispatch({ type: 'send', recording });
    if (this.recorder) {
      try {
        recording = await this.recorder.stop();
      } catch (error) {
        if (session !== this.session) return false;
        this.recorder?.discard();
        if (!recording) {
          this.letGo();
          this.dispatch({ type: 'problem', problem: problemOf(error) });
          return false;
        }
      }
      if (session !== this.session) return false;
      this.letGo();
    }
    if (!recording) return false;

    this.upload = new AbortController();
    const { signal } = this.upload;
    try {
      await deliver(recording, (progress) => this.dispatch({ type: 'progress', progress }), signal);
      if (session !== this.session) return false;
      this.dispatch({ type: 'sent' });
      return true;
    } catch (error) {
      if (session !== this.session) return false;
      if (signal.aborted) this.dispatch({ type: 'review', recording, canResume: false });
      else {
        this.dispatch({ type: 'failed', recording, tooLarge: isTooLarge(error) });
      }
      return false;
    }
  };

  /** Stops an upload and goes back to the recording. */
  cancelSending = (): void => this.upload?.abort();

  /** The composer goes away: the microphone stops, an unsent recording stays. */
  leave = (): void => {
    const { phase } = this.state;
    if (phase === 'opening' || phase === 'problem') this.discard();
    else if (this.recorder && phase !== 'sending') this.finish();
  };

  /** Ends the recording; what was said so far can be listened to, sent or discarded. */
  private finish = (cause?: StopCause): Promise<void> =>
    this.whileStopping(async (recorder) => {
      const recording = await recorder.stop();
      this.letGo();
      return { type: 'review', recording, canResume: false, cause };
    }, true);

  private check = (): void => {
    if (this.state.phase !== 'recording') return;
    if (this.elapsedMs() >= MAX_RECORDING_MS) this.finish('limit');
    else if (this.deps.inBackground()) this.pause();
  };

  /** Runs one stop or pause at a time and shows its result, or the fault. */
  private whileStopping = async (
    action: (recorder: MicRecorder) => Promise<VoiceEvent>,
    evenPaused = false
  ): Promise<void> => {
    const { recorder, session } = this;
    const { phase } = this.state;
    if (!recorder || (this.stopping && !evenPaused)) return;
    if (phase !== 'recording' && !(evenPaused && phase === 'review')) return;
    this.stopping = true;
    try {
      const event = await action(recorder);
      if (session === this.session) this.dispatch(event);
    } catch (error) {
      if (session !== this.session) return;
      recorder.discard();
      this.letGo();
      this.dispatch({ type: 'problem', problem: problemOf(error) });
    } finally {
      if (session === this.session) this.stopping = false;
    }
  };

  private letGo = (): void => {
    this.recorder = undefined;
    if (this.watch) clearInterval(this.watch);
    this.watch = undefined;
  };

  private dispatch = (event: VoiceEvent): void => {
    const next = voiceReducer(this.state, event);
    if (next === this.state) return;
    this.state = next;
    Array.from(this.listeners).forEach((listener) => listener());
  };
}
