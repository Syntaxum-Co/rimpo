import { useEffect, useState } from 'react';

const MINUTE_MS = 60 * 1000;

/** The current time, moving on every minute, so "2 min ago" keeps up while a tab is open. */
export const useMinuteNow = (): number => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), MINUTE_MS);
    return () => window.clearInterval(timer);
  }, []);
  return now;
};
