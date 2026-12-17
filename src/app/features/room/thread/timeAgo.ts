const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Short relative time for thread activity: "just now", "5 min ago", "3 h ago", "2 d ago".
 * Pass the interface language to get it in that language ("há 5 min.", "vor 3 Std.").
 */
export const timeAgo = (ts: number, now?: number, language?: string): string => {
  const diff = Math.max(0, (now ?? Date.now()) - ts);
  if (language && !language.startsWith('en') && typeof Intl.RelativeTimeFormat === 'function') {
    const format = new Intl.RelativeTimeFormat(language, { numeric: 'auto', style: 'short' });
    if (diff < MINUTE) return format.format(0, 'second');
    if (diff < HOUR) return format.format(-Math.floor(diff / MINUTE), 'minute');
    if (diff < DAY) return format.format(-Math.floor(diff / HOUR), 'hour');
    return format.format(-Math.floor(diff / DAY), 'day');
  }
  if (diff < MINUTE) return 'just now';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} h ago`;
  return `${Math.floor(diff / DAY)} d ago`;
};
