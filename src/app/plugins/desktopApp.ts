/**
 * The desktop apps' half of src-tauri/src/desktop.rs, and what keeps their page from behaving
 * like a web page: no browser menu, no reload or print keys, no selecting the whole interface.
 * The looks that go with it are under `.desktop-app` in src/index.css.
 */
type Invoke = (command: string, args?: unknown, options?: object) => Promise<unknown>;
type NativeWindow = { __TAURI_INTERNALS__?: { invoke: Invoke } };

const invoke = (): Invoke | undefined =>
  // eslint-disable-next-line no-underscore-dangle
  (window as unknown as NativeWindow).__TAURI_INTERNALS__?.invoke;

export const isDesktopApp = (): boolean =>
  !!invoke() && !/android/i.test(window.navigator.userAgent);

/** Sent by the Settings item of the macOS menu bar. */
export const OPEN_SETTINGS_EVENT = 'rimpo-open-settings';

const EDITABLE = 'input, textarea, [contenteditable="true"]';

const editable = (target: EventTarget | null): boolean =>
  target instanceof Element && !!target.closest(EDITABLE);

/** The system's menu is for text: a field, or what is selected. The rest has the app's own. */
export const wantsSystemMenu = (target: EventTarget | null, selected: string): boolean =>
  editable(target) || selected.trim().length > 0;

type Keys = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

/** Keys that a browser takes for itself and that mean nothing in an app. */
export const isBrowserKey = (
  { key, ctrlKey, metaKey, altKey }: Keys,
  inField: boolean
): boolean => {
  if (['F3', 'F5', 'F7', 'BrowserRefresh'].includes(key)) return true;
  if (altKey || !(ctrlKey || metaKey)) return false;
  const letter = key.toLowerCase();
  if (letter === 'a') return !inField;
  return ['f', 'g', 'j', 'o', 'p', 'r', 's', 'u'].includes(letter);
};

export const installDesktopBehavior = (target: Window): void => {
  if (!isDesktopApp()) return;
  target.document.documentElement.classList.add('desktop-app');
  target.addEventListener(
    'contextmenu',
    (event) => {
      if (!wantsSystemMenu(event.target, String(target.getSelection() ?? ''))) {
        event.preventDefault();
      }
    },
    { capture: true }
  );
  // After the page's own shortcuts, some of which are the same keys.
  target.addEventListener('keydown', (event) => {
    if (isBrowserKey(event, editable(event.target))) event.preventDefault();
  });
};

/** The window opens at the first call. Without `dark` it follows the system. */
export const windowReady = (dark?: boolean): void => {
  if (isDesktopApp()) invoke()?.('window_ready', { dark }).catch(() => undefined);
};

/** How many messages ask for the person, on the app's icon. */
export const setBadge = (count: number): void => {
  if (isDesktopApp()) invoke()?.('set_badge', { count }).catch(() => undefined);
};

const MENU_WORDS = {
  about: 'about',
  settings: 'settings',
  services: 'services',
  hide: 'hide',
  hideOthers: 'hide_others',
  showAll: 'show_all',
  quit: 'quit',
  edit: 'edit',
  undo: 'undo',
  redo: 'redo',
  cut: 'cut',
  copy: 'copy',
  paste: 'paste',
  selectAll: 'select_all',
  view: 'view',
  fullscreen: 'fullscreen',
  window: 'window',
  minimize: 'minimize',
  zoom: 'zoom',
  close: 'close',
};

/** The macOS menu bar, in the app's language. */
export const setMenu = (t: (key: string) => string): void => {
  if (!isDesktopApp() || !/macintosh/i.test(window.navigator.userAgent)) return;
  const words = Object.fromEntries(
    Object.entries(MENU_WORDS).map(([name, key]) => [name, t(`Desktop.menu.${key}`)])
  );
  invoke()?.('set_menu', { words }).catch(() => undefined);
};

/** The system's "Save as". False when the person cancelled; rejects when it was not written. */
export const saveWithDesktop = async (blob: Blob, name: string): Promise<boolean> => {
  const content = new Uint8Array(await blob.arrayBuffer());
  const saved = await invoke()?.('save_file', content, {
    headers: { 'x-file-name': encodeURIComponent(name) },
  });
  return saved === true;
};
