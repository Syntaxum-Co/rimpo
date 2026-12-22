import { describe, expect, it } from 'vitest';
import {
  CANCEL_SLIDE,
  IDLE,
  LOCK_SLIDE,
  releaseResult,
  slideResult,
  TAP_MS,
  VoiceEvent,
  voiceReducer,
  VoiceState,
} from './voiceState';

const recording = { blob: new Blob(['x']), durationMs: 1000 };
const run = (events: VoiceEvent[], from: VoiceState = IDLE) => events.reduce(voiceReducer, from);

describe('voiceReducer', () => {
  it('goes from the press to a sent message', () => {
    const held = run([{ type: 'start', held: true }, { type: 'opened' }]);
    expect(held).toEqual({ phase: 'recording', held: true });
    expect(run([{ type: 'lock' }], held)).toEqual({ phase: 'recording', held: false });
    const sending = run([{ type: 'send' }, { type: 'progress', progress: 0.5 }], held);
    expect(sending).toMatchObject({ phase: 'sending', progress: 0.5 });
    expect(run([{ type: 'sent' }], sending)).toBe(IDLE);
  });
  it('locks while the microphone is still opening', () => {
    expect(run([{ type: 'start', held: true }, { type: 'lock' }, { type: 'opened' }])).toEqual({
      phase: 'recording',
      held: false,
    });
  });
  it('resumes a pause, but not a recording that ended', () => {
    const live = run([{ type: 'start', held: false }, { type: 'opened' }]);
    const paused = run([{ type: 'review', recording, canResume: true }], live);
    expect(run([{ type: 'resume' }], paused).phase).toBe('recording');
    const ended = run([{ type: 'review', recording, canResume: false, cause: 'limit' }], live);
    expect(run([{ type: 'resume' }], ended)).toBe(ended);
  });
  it('keeps the recording when the upload fails, and sends it again', () => {
    const sending: VoiceState = { phase: 'sending', recording, progress: 1 };
    const failed = run([{ type: 'failed', recording, tooLarge: false }], sending);
    expect(failed).toEqual({ phase: 'failed', recording, tooLarge: false });
    expect(run([{ type: 'send', recording }], failed)).toEqual({
      phase: 'sending',
      recording,
      progress: 0,
    });
  });
  it('ignores events that do not fit', () => {
    const failed: VoiceState = { phase: 'failed', recording, tooLarge: false };
    (['opened', 'lock', 'resume', 'sent'] as const).forEach((type) => {
      expect(voiceReducer(failed, { type })).toBe(failed);
      expect(voiceReducer(IDLE, { type })).toBe(IDLE);
    });
    expect(voiceReducer(failed, { type: 'start', held: false })).toBe(failed);
  });
});

describe('the phone gesture', () => {
  it('discards to the left and locks upwards', () => {
    expect(slideResult(-20, -20)).toBeUndefined();
    expect(slideResult(-CANCEL_SLIDE, 0)).toBe('cancel');
    expect(slideResult(0, -LOCK_SLIDE)).toBe('lock');
    expect(slideResult(CANCEL_SLIDE, LOCK_SLIDE)).toBeUndefined();
    expect(slideResult(-CANCEL_SLIDE - 40, -LOCK_SLIDE)).toBe('cancel');
  });
  it('sends after a hold; a tap or an early end goes on hands-free', () => {
    const live: VoiceState = { phase: 'recording', held: true };
    expect(releaseResult(live, TAP_MS)).toBe('send');
    expect(releaseResult(live, TAP_MS - 1)).toBe('lock');
    expect(releaseResult({ phase: 'opening', held: true }, 0)).toBe('lock');
  });
});
