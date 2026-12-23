import { useCallback, useEffect, useState } from 'react';

// How the Android app receives messages while its page is out of sight (see
// src-tauri/android-overlay/SyncService.kt). The bridge answers `state` and opens `battery`.
type BackgroundBridge = {
  postMessage: (command: 'state' | 'battery') => void;
  addEventListener: (type: 'message', listener: (event: MessageEvent<string>) => void) => void;
  removeEventListener: (type: 'message', listener: (event: MessageEvent<string>) => void) => void;
};

const bridge = () =>
  (window as Window & { rimpoAndroidBackground?: BackgroundBridge }).rimpoAndroidBackground;

const STATES = ['connected', 'polling', 'retrying', 'signed_out', 'unavailable'] as const;

type State = typeof STATES[number];

/** What the settings say about each state. */
export const BACKGROUND_SUMMARIES: Record<State, { text: string; problem?: boolean }> = {
  connected: { text: 'Phone.background.connected' },
  polling: { text: 'Phone.background.polling' },
  retrying: { text: 'Phone.background.retrying', problem: true },
  signed_out: { text: 'Phone.background.signed_out', problem: true },
  unavailable: { text: 'Phone.background.unavailable', problem: true },
};

export type BackgroundState = {
  /** The app may show notifications. */
  allowed: boolean;
  /** Battery saving leaves the app alone. */
  battery: boolean;
  /** The person, or the phone's maker, forbade the app any work in the background. */
  restricted: boolean;
  /** Undefined until the service has run once. */
  state?: State;
};

export const parseBackgroundState = (data: unknown): BackgroundState | undefined => {
  if (typeof data !== 'string') return undefined;
  try {
    const { allowed, battery, restricted, state } = JSON.parse(data);
    return {
      allowed: allowed === true,
      battery: battery === true,
      restricted: restricted === true,
      state: STATES.find((known) => known === state),
    };
  } catch {
    return undefined;
  }
};

const REFRESH_MS = 5000;

/** Only in the Android app. */
export const hasAndroidBackground = () => !!bridge();

/** The state, kept fresh while something shows it. */
export const useAndroidBackground = () => {
  const [state, setState] = useState<BackgroundState>();

  useEffect(() => {
    const target = bridge();
    if (!target) return undefined;
    const receive = ({ data }: MessageEvent<string>) =>
      setState((last) => parseBackgroundState(data) ?? last);
    const refresh = () => target.postMessage('state');
    target.addEventListener('message', receive);
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    // Back from one of Android's own questions.
    window.addEventListener('rimpo-app-resume', refresh);
    return () => {
      target.removeEventListener('message', receive);
      window.clearInterval(timer);
      window.removeEventListener('rimpo-app-resume', refresh);
    };
  }, []);

  const askBattery = useCallback(() => bridge()?.postMessage('battery'), []);
  return { state, askBattery };
};
