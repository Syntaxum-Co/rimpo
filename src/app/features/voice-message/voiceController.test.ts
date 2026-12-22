import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MicRecorder, VoiceError } from './micRecorder';
import { SendRecording, VoiceController } from './voiceController';
import { MAX_RECORDING_MS } from './voiceState';

const recording = { blob: new Blob(['x']), durationMs: 1000 };

const setup = () => {
  const mic = { open: false, elapsed: 0, onEnded: () => undefined as void };
  const recorder: MicRecorder = {
    levels: [],
    elapsedMs: () => mic.elapsed,
    pause: async () => recording,
    resume: () => undefined,
    stop: async () => {
      mic.open = false;
      return recording;
    },
    discard: () => {
      mic.open = false;
    },
  };
  const app = { background: false };
  const openRecorder = vi.fn(async (onEnded: () => void) => {
    mic.open = true;
    mic.onEnded = onEnded;
    return recorder;
  });
  const controller = new VoiceController({ openRecorder, inBackground: () => app.background });
  const phase = () => controller.getState().phase;
  return { controller, mic, app, recorder, openRecorder, phase };
};
const delivered: SendRecording = async () => undefined;

describe('VoiceController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('records, sends and lets go of the microphone', async () => {
    const { controller, mic, phase } = setup();
    await controller.start(false);
    expect(phase()).toBe('recording');
    expect(await controller.send(delivered)).toBe(true);
    expect(phase()).toBe('idle');
    expect(mic.open).toBe(false);
  });

  it('lets go of the microphone when discarded, before or after it opens', async () => {
    const { controller, mic, phase } = setup();
    const starting = controller.start(true);
    controller.discard();
    await starting;
    expect(phase()).toBe('idle');
    expect(mic.open).toBe(false);

    await controller.start(false);
    await controller.pause();
    expect(phase()).toBe('review');
    controller.discard();
    expect(mic.open).toBe(false);
  });

  it('explains a refused microphone and can try again', async () => {
    const { controller, openRecorder } = setup();
    openRecorder.mockRejectedValueOnce(new VoiceError('denied'));
    await controller.start(false);
    expect(controller.getState()).toEqual({ phase: 'problem', problem: 'denied' });
    await controller.start(false);
    expect(controller.getState().phase).toBe('recording');
  });

  it('keeps the recording when sending fails, and retries it', async () => {
    const { controller, phase } = setup();
    await controller.start(false);
    const fail: SendRecording = async () => {
      throw Object.assign(new Error('no'), { errcode: 'M_TOO_LARGE' });
    };
    expect(await controller.send(fail)).toBe(false);
    expect(controller.getState()).toEqual({ phase: 'failed', recording, tooLarge: true });
    const again = vi.fn(delivered);
    expect(await controller.send(again)).toBe(true);
    expect(again.mock.calls[0][0]).toBe(recording);
    expect(phase()).toBe('idle');
  });

  it('goes back to the recording when an upload is stopped', async () => {
    const { controller } = setup();
    await controller.start(false);
    const sending = controller.send(
      (_, __, signal) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('stopped')));
        })
    );
    await vi.advanceTimersByTimeAsync(0);
    controller.cancelSending();
    await sending;
    expect(controller.getState()).toMatchObject({ phase: 'review', recording, canResume: false });
  });

  it('stops at the longest length and keeps what was said', async () => {
    const { controller, mic } = setup();
    await controller.start(false);
    mic.elapsed = MAX_RECORDING_MS;
    await vi.advanceTimersByTimeAsync(300);
    expect(controller.getState()).toMatchObject({ phase: 'review', cause: 'limit' });
    expect(mic.open).toBe(false);
  });

  it('pauses when the app goes to the background', async () => {
    const { controller, app } = setup();
    await controller.start(true);
    app.background = true;
    await vi.advanceTimersByTimeAsync(300);
    expect(controller.getState()).toMatchObject({ phase: 'review', canResume: true });
  });

  it('keeps the recording when the microphone is unplugged, even while paused', async () => {
    const { controller, mic } = setup();
    await controller.start(false);
    await controller.pause();
    mic.onEnded();
    await vi.advanceTimersByTimeAsync(0);
    expect(controller.getState()).toMatchObject({
      phase: 'review',
      canResume: false,
      cause: 'interrupted',
    });
  });

  it('leaves the room without the microphone but with the recording', async () => {
    const { controller, mic, phase } = setup();
    await controller.start(false);
    controller.leave();
    await vi.advanceTimersByTimeAsync(0);
    expect(mic.open).toBe(false);
    expect(controller.getState()).toMatchObject({ phase: 'review', recording, canResume: false });
    controller.discard();

    controller.start(true);
    controller.leave();
    await vi.advanceTimersByTimeAsync(0);
    expect(phase()).toBe('idle');
    expect(mic.open).toBe(false);
  });

  it('shows a fault instead of hanging when the recorder breaks', async () => {
    const { controller, mic, recorder } = setup();
    recorder.stop = async () => {
      throw new VoiceError('broken');
    };
    await controller.start(false);
    expect(await controller.send(delivered)).toBe(false);
    expect(controller.getState()).toEqual({ phase: 'problem', problem: 'broken' });
    expect(mic.open).toBe(false);
  });
});
