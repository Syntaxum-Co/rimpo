// Phone UI bridge to the Android activity (see src-tauri/android-overlay/MainActivity.kt).
declare global {
  interface Window {
    rimpoAndroidUi?: { postMessage(message: string): void };
  }
}

export type SystemBars = {
  navColor: string;
  navLightIcons: boolean;
  statusColor: string;
  statusLightIcons: boolean;
};
export type HapticKind = 'tick' | 'confirm';

// Read at call time: the bridge is injected by the WebView and replaced by fakes in tests.
const bridge = () => (typeof window === 'undefined' ? undefined : window.rimpoAndroidUi);

let lastBars: string | undefined;

export const setSystemBars = (bars: SystemBars): void => {
  const target = bridge();
  if (!target) return;
  const message = JSON.stringify({ type: 'bars', ...bars });
  if (message === lastBars) return;
  lastBars = message;
  target.postMessage(message);
};

export const haptic = (kind: HapticKind): void => {
  bridge()?.postMessage(JSON.stringify({ type: 'haptic', kind }));
};

let readySent = false;

/** Tells the activity the app has drawn its first frame, so the native splash can go. */
export const appReady = (): void => {
  const target = bridge();
  if (!target || readySent) return;
  readySent = true;
  target.postMessage(JSON.stringify({ type: 'ready' }));
};
