const LOCKED = ', maximum-scale=1, user-scalable=no';

let locks = 0;
let original: string | undefined;

/**
 * Stops pinch and double-tap zoom while the phone UI is on screen, as native apps do. Mobile
 * browsers honor the viewport tag; the Android activity also turns WebView zoom off. Calls nest:
 * the tag is restored when the last lock is released.
 */
export const lockPageZoom = (doc: Document = document): (() => void) => {
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) return () => undefined;
  if (locks === 0) {
    original = meta.content;
    meta.content = original + LOCKED;
  }
  locks += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks -= 1;
    if (locks === 0 && original !== undefined) meta.content = original;
  };
};
