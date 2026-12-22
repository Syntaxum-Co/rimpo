import {
  atomWithLocalStorage,
  getLocalStorageItem,
  setLocalStorageItem,
} from './utils/atomWithLocalStorage';

const NAV_WIDTH = 'rimpoNavWidth';

export const NAV_WIDTH_MIN = 200;
export const NAV_WIDTH_MAX = 420;

export const clampNavWidth = (width: number): number =>
  Math.round(Math.min(NAV_WIDTH_MAX, Math.max(NAV_WIDTH_MIN, width)));

/** A stored width, or none (the default one) when it is missing or damaged. */
export const parseNavWidth = (stored: unknown): number | undefined =>
  typeof stored === 'number' && Number.isFinite(stored) ? clampNavWidth(stored) : undefined;

/** The width of the desktop sidebars in pixels, on this device; `undefined` is the default. */
export const navWidthAtom = atomWithLocalStorage<number | undefined>(
  NAV_WIDTH,
  (key) => parseNavWidth(getLocalStorageItem<unknown>(key, undefined)),
  (key, width) => {
    if (width === undefined) localStorage.removeItem(key);
    else setLocalStorageItem(key, width);
  }
);
