const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Short relative time for thread activity: "just now", "5 min ago", "3 h ago", "2 d ago". */
export const timeAgo = (ts: number, now = Date.now()): string => {
  const diff = Math.max(0, now - ts);
  if (diff < MINUTE) return 'just now';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} h ago`;
  return `${Math.floor(diff / DAY)} d ago`;
};
