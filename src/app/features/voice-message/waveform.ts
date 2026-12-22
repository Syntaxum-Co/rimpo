/** Loudness of a voice recording: measured while recording, sent as MSC1767's waveform. */

/** MSC1767: each value of a waveform is an integer between 0 and 1024. */
export const WAVEFORM_MAX = 1024;
/** Values sent with a message, enough for any player's width. */
export const WAVEFORM_SAMPLES = 100;
/** One loudness value is kept for each slot of this length. */
export const LEVEL_SLOT_MS = 80;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

// Speech sits around −35 dB to −12 dB; quieter than this counts as silence.
const SILENCE_DB = -55;
const LOUD_DB = -10;

/** Loudness between 0 and 1 of one analyser window (samples between −1 and 1). */
export const levelOf = (samples: ArrayLike<number>): number => {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / samples.length);
  if (rms === 0) return 0;
  const db = 20 * Math.log10(rms);
  return clamp((db - SILENCE_DB) / (LOUD_DB - SILENCE_DB), 0, 1);
};

/**
 * `count` values from any number of them: the loudest of each slice when there are more, the
 * nearest when there are fewer.
 */
export const resample = (values: readonly number[], count: number): number[] => {
  if (values.length === 0 || count <= 0) return [];
  return Array.from({ length: count }, (_, i) => {
    const start = Math.floor((i * values.length) / count);
    const end = Math.max(start + 1, Math.floor(((i + 1) * values.length) / count));
    let loudest = 0;
    for (let j = start; j < end; j += 1) loudest = Math.max(loudest, values[j]);
    return loudest;
  });
};

// A recording this quiet is not stretched to the full height, so silence still looks silent.
const QUIET_PEAK = 0.25;

/** The waveform sent with a message, or undefined when nothing was measured. */
export const waveformFromLevels = (levels: readonly number[]): number[] | undefined => {
  const values = resample(levels, Math.min(WAVEFORM_SAMPLES, levels.length));
  if (values.length === 0) return undefined;
  const peak = Math.max(QUIET_PEAK, ...values);
  return values.map((value) => Math.round(clamp(value / peak, 0, 1) * WAVEFORM_MAX));
};

/**
 * Bar heights between 0 and 1 for a player `count` bars wide. A waveform from another client
 * may use another range (some send 0 to 256), so the loudest value reaches the top.
 */
export const barsFromWaveform = (waveform: readonly number[], count: number): number[] => {
  const values = resample(waveform, count);
  const peak = Math.max(1, ...values);
  return values.map((value) => value / peak);
};

/** `m:ss`, or `h:mm:ss` from one hour. */
export const formatDuration = (ms: number): string => {
  const total = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  const seconds = String(total % 60).padStart(2, '0');
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}:${seconds}`;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${seconds}`;
};

/** The length of a whole message: rounded, and never "0:00" for one that has sound. */
export const formatLength = (ms: number): string =>
  formatDuration(ms > 0 ? Math.max(1000, Math.round(ms / 1000) * 1000) : 0);
