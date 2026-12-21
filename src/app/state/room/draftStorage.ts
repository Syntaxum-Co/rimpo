import { Descendant } from 'slate';

/**
 * Unsent text, kept in this browser so a reload does not lose it.
 *
 * Only rooms without encryption are stored: their messages are readable by their servers anyway.
 * Text for an encrypted room is meant for its members' devices only, and localStorage is plain
 * text on disk, so those drafts stay in memory. Signing out clears localStorage as a whole, and
 * a draft is never written or read for anyone but the signed-in account. Nothing here logs.
 */
const STORAGE_KEY = 'rimpo.composerDrafts';
const VERSION = 1;
export const MAX_DRAFTS = 200;
export const MAX_DRAFT_LENGTH = 20_000;

type StoredDraft = { content: Descendant[]; ts: number };
type StoredDrafts = { version: number; userId: string; drafts: Record<string, StoredDraft> };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNode = (value: unknown): boolean =>
  isObject(value) &&
  (typeof value.text === 'string' ||
    (typeof value.type === 'string' &&
      Array.isArray(value.children) &&
      value.children.length > 0 &&
      value.children.every(isNode)));

/** The editor breaks on malformed nodes, so stored text is checked before it goes in. */
const isDraftContent = (value: unknown): value is Descendant[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((node) => isNode(node) && 'children' in node);

const signedInUser = (): string | null => localStorage.getItem('cinny_user_id');

const load = (): Record<string, StoredDraft> => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!isObject(stored) || stored.version !== VERSION || stored.userId !== signedInUser()) {
      return {};
    }
    if (!isObject(stored.drafts)) return {};
    return Object.fromEntries(
      Object.entries(stored.drafts).filter(
        (entry): entry is [string, StoredDraft] =>
          isObject(entry[1]) && typeof entry[1].ts === 'number' && isDraftContent(entry[1].content)
      )
    );
  } catch {
    return {};
  }
};

export const readStoredDraft = (key: string): Descendant[] => load()[key]?.content ?? [];

export const readStoredDraftKeys = (): string[] => Object.keys(load());

/** Keeps a draft, or forgets it when `content` is undefined or too long to keep. */
export const writeStoredDraft = (key: string, content?: Descendant[], now = Date.now()): void => {
  const userId = signedInUser();
  // Signed out in the meantime: storage was cleared and must stay so.
  if (!userId) return;
  const drafts = load();
  const keep = content !== undefined && JSON.stringify(content).length <= MAX_DRAFT_LENGTH;
  if (!keep && !(key in drafts)) return;
  delete drafts[key];
  if (keep) drafts[key] = { content, ts: now };
  const kept = Object.entries(drafts)
    .sort(([, a], [, b]) => b.ts - a.ts)
    .slice(0, MAX_DRAFTS);
  try {
    if (kept.length === 0) {
      localStorage.removeItem(STORAGE_KEY);
      return;
    }
    const stored: StoredDrafts = { version: VERSION, userId, drafts: Object.fromEntries(kept) };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Storage is full or blocked: the draft still lives in memory.
  }
};
