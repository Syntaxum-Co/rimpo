import { duration, easing, MOTION_OK } from '../styles/Motion.css';

// Moving one of these to another parent reloads or stops it.
const UNMOVABLE = 'iframe, video, audio, canvas';

/**
 * Fades out what leaves `container` (menus, popouts, dialogs, tooltips). React has already let
 * go of the removed element, so it is shown once more in a container of its own, out of reach
 * of the pointer, the keyboard and assistive technology, and dropped when the fade ends.
 * Nothing waits for it: the state behind it has changed by then. Returns a way to stop.
 */
export const softExit = (container: HTMLElement): (() => void) => {
  const leaving = document.createElement('div');
  leaving.inert = true;
  leaving.setAttribute('aria-hidden', 'true');
  leaving.style.pointerEvents = 'none';
  container.after(leaving);

  // Scroll positions are lost with the element, and a list must not jump while it fades.
  const scrolled = new Map<Element, number>();
  const handleScroll = (event: Event) => {
    if (event.target instanceof Element) scrolled.set(event.target, event.target.scrollTop);
  };
  container.addEventListener('scroll', handleScroll, { capture: true, passive: true });

  const observer = new MutationObserver((records) => {
    const still = !window.matchMedia(MOTION_OK).matches;
    records.forEach(({ removedNodes }) =>
      removedNodes.forEach((node) => {
        if (still || !(node instanceof HTMLElement) || node.isConnected) return;
        if (node.querySelector(UNMOVABLE)) return;
        leaving.append(node);
        scrolled.forEach((top, element) => {
          if (node.contains(element)) element.scrollTo({ top });
        });
        // Its own entrance would run again otherwise.
        node.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
        const fade = node.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: parseInt(duration.Fast, 10),
          easing: easing.Exit,
          fill: 'forwards',
        });
        const drop = () => node.remove();
        fade.finished.then(drop, drop);
      })
    );
    scrolled.clear();
  });
  observer.observe(container, { childList: true });

  return () => {
    observer.disconnect();
    container.removeEventListener('scroll', handleScroll, { capture: true });
    leaving.remove();
  };
};
