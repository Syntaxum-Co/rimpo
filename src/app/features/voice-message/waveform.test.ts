import { describe, expect, it } from 'vitest';
import {
  barsFromWaveform,
  formatDuration,
  formatLength,
  levelOf,
  resample,
  waveformFromLevels,
  WAVEFORM_MAX,
  WAVEFORM_SAMPLES,
} from './waveform';

describe('levelOf', () => {
  it('is 0 for silence and grows with loudness, up to 1', () => {
    const tone = (gain: number) =>
      Float32Array.from({ length: 2048 }, (_, i) => gain * Math.sin(i / 5));
    expect(levelOf(new Float32Array(2048))).toBe(0);
    expect(levelOf([])).toBe(0);
    const quiet = levelOf(tone(0.01));
    const loud = levelOf(tone(0.2));
    expect(quiet).toBeGreaterThan(0);
    expect(loud).toBeGreaterThan(quiet);
    expect(levelOf(tone(1))).toBe(1);
  });
});

describe('resample', () => {
  it('keeps the loudest value of each slice', () => {
    expect(resample([1, 9, 2, 3, 8, 0], 3)).toEqual([9, 3, 8]);
  });
  it('repeats values when there are fewer than asked', () => {
    expect(resample([1, 5], 4)).toEqual([1, 1, 5, 5]);
    expect(resample([], 4)).toEqual([]);
  });
});

describe('waveformFromLevels', () => {
  it('sends at most 100 integers between 0 and 1024', () => {
    const waveform = waveformFromLevels(Array.from({ length: 900 }, (_, i) => (i % 10) / 12));
    expect(waveform).toHaveLength(WAVEFORM_SAMPLES);
    waveform?.forEach((value) => {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(WAVEFORM_MAX);
    });
    expect(Math.max(...(waveform ?? []))).toBe(WAVEFORM_MAX);
  });
  it('does not turn near silence into a loud waveform, and has none without levels', () => {
    expect(Math.max(...(waveformFromLevels([0.02, 0.03]) ?? []))).toBeLessThan(200);
    expect(waveformFromLevels([])).toBeUndefined();
  });
});

describe('barsFromWaveform', () => {
  it('fits any range to the full height', () => {
    expect(barsFromWaveform([0, 128, 256], 3)).toEqual([0, 0.5, 1]);
    expect(barsFromWaveform([0, 0], 2)).toEqual([0, 0]);
  });
});

describe('durations', () => {
  it('formats positions by the second that passed', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(59_999)).toBe('0:59');
    expect(formatDuration(61_000)).toBe('1:01');
    expect(formatDuration(3_725_000)).toBe('1:02:05');
    expect(formatDuration(Infinity)).toBe('0:00');
  });
  it('rounds lengths and never shows a sound as 0:00', () => {
    expect(formatLength(300)).toBe('0:01');
    expect(formatLength(59_700)).toBe('1:00');
    expect(formatLength(0)).toBe('0:00');
  });
});
