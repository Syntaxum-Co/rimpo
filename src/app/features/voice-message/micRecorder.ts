import { webmToOggOpus } from './oggOpus';
import type { Recording, VoiceProblem } from './voiceState';
import { LEVEL_SLOT_MS, levelOf, waveformFromLevels } from './waveform';

/** A recording that could not start or went wrong, with the reason the composer explains. */
export class VoiceError extends Error {
  readonly problem: VoiceProblem;

  constructor(problem: VoiceProblem) {
    super(`Voice recording: ${problem}`);
    this.name = 'VoiceError';
    this.problem = problem;
  }
}

/** One recording in progress. It holds the microphone until `stop` or `discard`. */
export type MicRecorder = {
  /** Loudness so far, one value (0 to 1) per `LEVEL_SLOT_MS`. */
  levels: readonly number[];
  /** Recorded time, without pauses. */
  elapsedMs: () => number;
  /** Pauses, and gives what was recorded so far to listen to. */
  pause: () => Promise<Recording>;
  resume: () => void;
  /** Ends the recording and lets go of the microphone. */
  stop: () => Promise<Recording>;
  /** Lets go of the microphone and drops the audio. */
  discard: () => void;
};

/** Ogg/Opus first: it is what Matrix voice messages use. WebM/Opus is moved to Ogg after. */
const FORMATS = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];
const BITS_PER_SECOND = 32000;
const CHUNK_MS = 1000;

const recordingFormat = (): string | undefined => {
  if (typeof window.MediaRecorder !== 'function') return undefined;
  return FORMATS.find((format) => window.MediaRecorder.isTypeSupported(format));
};

export const problemOf = (error: unknown): VoiceProblem => {
  if (error instanceof VoiceError) return error.problem;
  const name = error instanceof Error || error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no-microphone';
  if (name === 'NotSupportedError') return 'unsupported';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'broken';
};

const toRecording = async (
  chunks: readonly Blob[],
  format: string,
  measuredMs: number,
  levels: readonly number[]
): Promise<Recording> => {
  const type = format.split(';')[0];
  const recorded = new Blob([...chunks], { type });
  if (recorded.size === 0) throw new VoiceError('broken');
  const waveform = waveformFromLevels(levels);
  if (type === 'audio/webm') {
    const ogg = webmToOggOpus(new Uint8Array(await recorded.arrayBuffer()));
    if (ogg) {
      const blob = new Blob([ogg.bytes], { type: 'audio/ogg' });
      return { blob, durationMs: ogg.durationMs, waveform };
    }
  }
  return { blob: recorded, durationMs: measuredMs, waveform };
};

/**
 * Asks for the microphone and starts recording. `onEnded` runs when the recording stops by
 * itself: the microphone was unplugged, or another app or the system took it.
 */
export const openMicRecorder = async (onEnded: () => void): Promise<MicRecorder> => {
  const format = recordingFormat();
  if (!format || !navigator.mediaDevices?.getUserMedia) throw new VoiceError('unsupported');

  const stream = await navigator.mediaDevices
    .getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    })
    .catch((error) => {
      throw new VoiceError(problemOf(error));
    });

  let audioContext: AudioContext | undefined;
  let sampler: number | undefined;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    window.clearInterval(sampler);
    stream.getTracks().forEach((track) => track.stop());
    audioContext?.close().catch(() => undefined);
  };

  try {
    const chunks: Blob[] = [];
    let waiting: (() => void) | undefined;
    const recorder = new MediaRecorder(stream, {
      mimeType: format,
      audioBitsPerSecond: BITS_PER_SECOND,
    });
    recorder.addEventListener('dataavailable', ({ data }) => {
      if (data.size > 0) chunks.push(data);
      waiting?.();
    });
    const stopped = new Promise<void>((resolve) => {
      recorder.addEventListener('stop', () => resolve(), { once: true });
    });

    // Recorded time: the stretches between pauses.
    let recordedMs = 0;
    let runningSince: number | undefined;
    const elapsedMs = () =>
      recordedMs + (runningSince === undefined ? 0 : performance.now() - runningSince);
    const setRunning = (running: boolean) => {
      recordedMs = elapsedMs();
      runningSince = running ? performance.now() : undefined;
    };

    // Levels are a decoration: without them the message goes out with no waveform.
    const levels: number[] = [];
    try {
      audioContext = new AudioContext();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      audioContext.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      sampler = window.setInterval(() => {
        if (runningSince === undefined) return;
        analyser.getFloatTimeDomainData(samples);
        const level = levelOf(samples);
        // By time, not by tick: a hidden tab runs its timers once a second.
        const slots = Math.floor(elapsedMs() / LEVEL_SLOT_MS);
        while (levels.length < slots) levels.push(level);
      }, LEVEL_SLOT_MS / 2);
    } catch (error) {
      console.warn('Voice recording without levels:', error);
    }

    let ending = false;
    const handleEnded = () => {
      if (ending) return;
      onEnded();
    };
    stream.getAudioTracks().forEach((track) => track.addEventListener('ended', handleEnded));
    recorder.addEventListener('error', handleEnded);

    recorder.start(CHUNK_MS);
    setRunning(true);

    return {
      levels,
      elapsedMs,
      pause: async () => {
        setRunning(false);
        if (recorder.state === 'inactive') await stopped;
        else {
          recorder.pause();
          const flushed = new Promise<void>((resolve) => {
            waiting = resolve;
          });
          recorder.requestData();
          await flushed;
          waiting = undefined;
        }
        return toRecording(chunks, format, elapsedMs(), levels);
      },
      resume: () => {
        recorder.resume();
        setRunning(true);
      },
      stop: async () => {
        ending = true;
        setRunning(false);
        if (recorder.state !== 'inactive') recorder.stop();
        await stopped;
        release();
        return toRecording(chunks, format, elapsedMs(), levels);
      },
      discard: () => {
        ending = true;
        if (recorder.state !== 'inactive') recorder.stop();
        release();
      },
    };
  } catch (error) {
    release();
    throw error;
  }
};
