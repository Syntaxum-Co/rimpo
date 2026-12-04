import { getThreadRootId } from '../../inbox/notificationTimeline';

/** How many recent searches the Search screen keeps on this device. */
export const RECENT_SEARCHES_MAX = 8;

const sameSearch = (a: string, b: string): boolean =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/**
 * The recent searches after running `term`: it goes first, an earlier copy of it (case and
 * outer spaces aside) is dropped, and only the last `RECENT_SEARCHES_MAX` are kept.
 */
export const addRecentSearch = (recent: string[], term: string): string[] => {
  const trimmed = term.trim();
  if (!trimmed) return recent;
  return [trimmed, ...recent.filter((item) => !sameSearch(item, trimmed))].slice(
    0,
    RECENT_SEARCHES_MAX
  );
};

/** Recent searches as local storage held them: strings only, deduplicated and capped. */
export const parseRecentSearches = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    .reduceRight<string[]>((recent, item) => addRecentSearch(recent, item), []);
};

/**
 * The words to highlight in results: the server's highlights plus the query's own words.
 * Synapse on SQLite sends no highlights, and Postgres sends stems that can miss the typed form.
 * When the server did send highlights, the query's 1-2 letter words ("a", "of") are left out,
 * as they would light up half of every message.
 */
export const highlightTerms = (highlights: string[], term: string): string[] => {
  const queryWords = term.split(/\s+/).filter((word) => highlights.length === 0 || word.length > 2);
  const words = [...highlights, ...queryWords].map((word) => word.trim()).filter(Boolean);
  const seen = new Set<string>();
  return words.filter((word) => {
    const key = word.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export type SnippetPart = { text: string; match: boolean };

// Characters of context kept before the first match when a message is long.
const LEAD = 32;

const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A message body as one line, split into matched and plain parts. When the first match sits
 * deep in a long message, the line starts shortly before it (at a word) with an ellipsis, so
 * the match shows in a one-line row.
 */
export const snippetParts = (body: string, terms: string[]): SnippetPart[] => {
  let text = body.replace(/\s+/g, ' ').trim();
  // Longer terms first, so "phones" wins over "phone" where both match.
  const pattern = terms
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join('|');
  if (!pattern) return [{ text, match: false }];
  const regex = new RegExp(`(${pattern})`, 'gi');
  const whole = new RegExp(`^(?:${pattern})$`, 'i');

  const first = text.search(regex);
  if (first > LEAD) {
    const space = text.lastIndexOf(' ', first - LEAD);
    const start = space === -1 ? first - LEAD : space + 1;
    text = `…${text.slice(start)}`;
  }

  return text
    .split(regex)
    .filter((part) => part !== '')
    .map((part) => ({ text: part, match: whole.test(part) }));
};

/** Where a result opens: its own event (an edit opens the message it edits), in its thread. */
export type ResultTarget = { eventId: string; threadRootId?: string };

export const resultTarget = (eventId: string, content: Record<string, unknown>): ResultTarget => {
  const relation = content['m.relates_to'] as
    | { rel_type?: unknown; event_id?: unknown }
    | undefined;
  if (relation?.rel_type === 'm.replace' && typeof relation.event_id === 'string') {
    return { eventId: relation.event_id };
  }
  const threadRootId = getThreadRootId(content);
  return threadRootId ? { eventId, threadRootId } : { eventId };
};

/**
 * Search results grouped by room across pages: each page groups runs of the same room, so a
 * room can come back on a later page. Rooms keep the order they first appeared in.
 */
export const groupByRoom = <T>(
  groups: Array<{ roomId: string; items: T[] }>
): Array<{ roomId: string; items: T[] }> => {
  const byRoom = new Map<string, T[]>();
  groups.forEach(({ roomId, items }) => {
    byRoom.set(roomId, [...(byRoom.get(roomId) ?? []), ...items]);
  });
  return Array.from(byRoom, ([roomId, items]) => ({ roomId, items }));
};

/**
 * One result per message it opens: an edit opens its original, so when both match, only the
 * first (the newer) stays.
 */
export const dedupeByTarget = <T>(items: T[], targetOf: (item: T) => string): T[] => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const target = targetOf(item);
    if (seen.has(target)) return false;
    seen.add(target);
    return true;
  });
};
