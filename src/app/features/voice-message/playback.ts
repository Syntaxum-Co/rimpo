import { useCallback, useEffect, useRef, useState } from 'react';
import { atom, useAtom } from 'jotai';

/** One voice message plays at a time: the one that starts pauses the one before. */
let current: HTMLAudioElement | undefined;
const claim = (audio: HTMLAudioElement) => {
  if (current !== audio) current?.pause();
  current = audio;
};
export const pausePlayback = (): void => current?.pause();

export const SPEEDS = [1, 1.5, 2] as const;
/** Chosen once for every voice message, until the app is reloaded. */
const speedAtom = atom<number>(1);
export const nextSpeed = (speed: number): number =>
  SPEEDS[(SPEEDS.findIndex((value) => value === speed) + 1) % SPEEDS.length];

export type VoicePlayback = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  playing: boolean;
  positionMs: number;
  /** From the message, or from the audio once it is loaded. */
  durationMs?: number;
  toggle: () => void;
  seek: (ms: number) => void;
  speed: number;
  changeSpeed: () => void;
};

/**
 * Plays one voice recording. `load` fetches (and decrypts) it on the first Play. Leaving the
 * screen stops it.
 */
export const useVoicePlayback = (
  load: () => Promise<Blob>,
  knownDurationMs: number | undefined
): VoicePlayback => {
  const [status, setStatus] = useState<VoicePlayback['status']>('idle');
  const [playing, setPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [audioDurationMs, setAudioDurationMs] = useState<number>();
  const [speed, setSpeed] = useAtom(speedAtom);
  const audioRef = useRef<HTMLAudioElement>();
  // Where Play starts: a scrub before the audio is loaded is kept here.
  const startAtRef = useRef(0);
  const disposeRef = useRef<() => void>();

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.playbackRate = speed;
  }, [speed]);

  // Another recording in the same place starts afresh.
  useEffect(
    () => () => {
      disposeRef.current?.();
      disposeRef.current = undefined;
      audioRef.current = undefined;
      startAtRef.current = 0;
      setStatus('idle');
      setPlaying(false);
      setPositionMs(0);
      setAudioDurationMs(undefined);
    },
    [load]
  );

  // `timeupdate` comes four times a second; the waveform needs a smoother clock.
  useEffect(() => {
    if (!playing) return undefined;
    let frame = 0;
    const update = () => {
      const audio = audioRef.current;
      if (audio) setPositionMs(Math.floor((audio.currentTime * 1000) / 50) * 50);
      frame = window.requestAnimationFrame(update);
    };
    frame = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(frame);
  }, [playing]);

  const play = useCallback((audio: HTMLAudioElement) => {
    claim(audio);
    audio.play().catch((error) => {
      // A browser that wants a fresh tap after the download leaves it ready to play.
      if (error?.name !== 'NotAllowedError' && error?.name !== 'AbortError') setStatus('error');
    });
  }, []);

  const open = useCallback(async () => {
    setStatus('loading');
    let disposed = false;
    let url: string | undefined;
    const audio = new Audio();
    const dispose = () => {
      disposed = true;
      audio.pause();
      audio.removeAttribute('src');
      if (url) URL.revokeObjectURL(url);
      if (current === audio) current = undefined;
    };
    disposeRef.current?.();
    disposeRef.current = dispose;
    try {
      const blob = await load();
      if (disposed) return;
      url = URL.createObjectURL(blob);
    } catch {
      if (!disposed) setStatus('error');
      return;
    }
    const listen = (name: string, listener: () => void) =>
      audio.addEventListener(name, () => {
        if (!disposed) listener();
      });
    listen('play', () => setPlaying(true));
    listen('pause', () => setPlaying(false));
    listen('error', () => {
      setPlaying(false);
      setStatus('error');
    });
    listen('ended', () => {
      audio.currentTime = 0;
      startAtRef.current = 0;
      setPlaying(false);
      setPositionMs(0);
    });
    listen('loadedmetadata', () => {
      setStatus('ready');
      // A recording made for streaming has no length of its own (Infinity).
      if (Number.isFinite(audio.duration)) setAudioDurationMs(audio.duration * 1000);
      if (startAtRef.current > 0) audio.currentTime = startAtRef.current / 1000;
    });
    audioRef.current = audio;
    audio.src = url;
    audio.defaultPlaybackRate = speed;
    audio.playbackRate = speed;
    play(audio);
  }, [load, play, speed]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (status === 'loading') return;
    if (status !== 'ready' || !audio) open();
    else if (audio.paused) play(audio);
    else audio.pause();
  }, [status, open, play]);

  const durationMs = knownDurationMs ?? audioDurationMs;
  const seek = useCallback(
    (ms: number) => {
      const next = Math.min(Math.max(0, ms), durationMs ?? 0);
      startAtRef.current = next;
      setPositionMs(next);
      const audio = audioRef.current;
      if (audio && status === 'ready') {
        const end = Number.isFinite(audio.duration) ? audio.duration : Infinity;
        audio.currentTime = Math.min(next / 1000, end);
      }
    },
    [durationMs, status]
  );

  const changeSpeed = useCallback(() => setSpeed(nextSpeed), [setSpeed]);

  return { status, playing, positionMs, durationMs, toggle, seek, speed, changeSpeed };
};
