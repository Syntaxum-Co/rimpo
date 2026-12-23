import { atom } from 'jotai';

/**
 * The desktop apps can keep running once their window is closed, with an icon near the clock
 * (src-tauri/src/running.rs). On macOS the app stays in the Dock instead.
 */
type Words = { open: string; quit: string; about: string };
type Wanted = { keep: boolean; inCall: boolean; unread: boolean; words: Words };
type NativeWindow = {
  __TAURI_INTERNALS__?: { invoke: (command: string, args: object) => Promise<unknown> };
};

const invoke = () =>
  // eslint-disable-next-line no-underscore-dangle
  (window as unknown as NativeWindow).__TAURI_INTERNALS__?.invoke;

export const canKeepRunning = (): boolean =>
  !!invoke() && !/android/i.test(window.navigator.userAgent);

export const staysInDock = (): boolean => /macintosh/i.test(window.navigator.userAgent);

/** Sent when the window was closed and rimpo stayed. */
export const WINDOW_CLOSED_EVENT = 'rimpo-window-closed';

/** Whether closing the window leaves rimpo running; false when the desktop has no such place. */
export const keepRunning = async (wanted: Wanted): Promise<boolean> =>
  (await invoke()?.('keep_running', wanted).catch(() => false)) === true;

/** The desktop has no place for the icon, although the person wants it. */
export const noPlaceForIconAtom = atom(false);
