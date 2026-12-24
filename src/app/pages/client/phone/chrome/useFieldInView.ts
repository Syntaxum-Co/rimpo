import { RefObject, useEffect } from 'react';

/** The keyboard makes a scrolling area shorter after a field in it got the focus. */
export const useFieldInView = (area: RefObject<HTMLElement>, active = true) => {
  useEffect(() => {
    const body = area.current;
    if (!active || !body) return undefined;
    let height = body.clientHeight;
    const observer = new ResizeObserver(() => {
      const shorter = body.clientHeight < height;
      height = body.clientHeight;
      const { activeElement } = document;
      if (!shorter || !activeElement || activeElement === body || !body.contains(activeElement)) {
        return;
      }
      // The middle of a text longer than the area may be far from where the person writes.
      const long = activeElement.clientHeight > body.clientHeight;
      activeElement.scrollIntoView({ block: long ? 'nearest' : 'center' });
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, [area, active]);
};
