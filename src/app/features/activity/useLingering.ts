import { useEffect, useRef, useState } from 'react';

/** How long a settled item stays where it was, so the list does not jump under the pointer. */
export const SETTLE_MS = 4000;

/**
 * What is still shown under "Needs you": the current ids, plus the ones that just left it, for
 * `SETTLE_MS`. The one open beside the list (`held`) waits until another one is opened.
 */
export const useLingering = (
  current: readonly string[],
  held?: string,
  settleMs = SETTLE_MS
): ReadonlySet<string> => {
  const [lingering, setLingering] = useState<ReadonlySet<string>>(new Set());
  const previous = useRef<readonly string[]>(current);
  const currentKey = current.join('\n');

  useEffect(() => {
    const now = currentKey ? currentKey.split('\n') : [];
    const left = previous.current.filter((id) => !now.includes(id));
    previous.current = now;
    if (left.length > 0) setLingering((ids) => new Set([...ids, ...left]));
  }, [currentKey]);

  useEffect(() => {
    const leaving = Array.from(lingering).filter((id) => id !== held);
    if (leaving.length === 0) return undefined;
    const timer = window.setTimeout(
      () => setLingering((ids) => new Set(Array.from(ids).filter((id) => !leaving.includes(id)))),
      settleMs
    );
    return () => window.clearTimeout(timer);
  }, [lingering, held, settleMs]);

  return lingering;
};
