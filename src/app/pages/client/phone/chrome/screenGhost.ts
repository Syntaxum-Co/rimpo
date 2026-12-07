export type ScreenGhost = {
  /** The copy, not yet in the document. */
  element: HTMLElement;
  /** Puts back the scroll offsets of the original; call once the copy is in the document. */
  restoreScroll: () => void;
};

// Attributes that name or address one element: a copy must not answer for the original.
const IDENTIFYING = ['id', 'name', 'for', 'data-testid', 'aria-controls', 'aria-labelledby'];
const LIVE_CONTENT = 'iframe, video, audio, object, embed';

/**
 * A static picture of a screen for its exit animation: a deep copy of its DOM without media or
 * embedded documents, hidden from assistive technology and unreachable by touch or focus.
 * Scroll offsets are copied too, so the list under a pushed screen does not jump to its top.
 */
export const captureScreenGhost = (screen: HTMLElement): ScreenGhost => {
  const element = screen.cloneNode(true) as HTMLElement;
  element.setAttribute('aria-hidden', 'true');
  element.setAttribute('inert', '');
  element.removeAttribute('data-phone-screen-page');
  element.setAttribute('data-phone-screen-ghost', '');
  const originals = screen.querySelectorAll('*');
  const copies = element.querySelectorAll('*');
  const scrolled: Array<{ index: number; top: number; left: number }> = [];
  originals.forEach((original, index) => {
    const copy = copies[index];
    IDENTIFYING.forEach((name) => copy?.removeAttribute(name));
    if (original.scrollTop || original.scrollLeft) {
      scrolled.push({ index, top: original.scrollTop, left: original.scrollLeft });
    }
  });
  // Media and embedded documents would load or play again in the copy: leave them out.
  element.querySelectorAll(LIVE_CONTENT).forEach((node) => node.remove());
  const restoreScroll = () => {
    scrolled.forEach(({ index, top, left }) => {
      const copy = copies[index];
      if (!copy) return;
      copy.scrollTop = top;
      copy.scrollLeft = left;
    });
  };
  return { element, restoreScroll };
};
