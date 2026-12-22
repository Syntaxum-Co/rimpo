import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Descendant } from 'slate';
import {
  MAX_DRAFTS,
  MAX_DRAFT_LENGTH,
  readStoredDraft,
  readStoredDraftKeys,
  writeStoredDraft,
} from './draftStorage';

const KEY = 'rimpo.composerDrafts';
const text = (value: string) =>
  [{ type: 'paragraph', children: [{ text: value }] }] as unknown as Descendant[];

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => store.set(key, value),
  removeItem: (key: string) => store.delete(key),
  clear: () => store.clear(),
});

beforeEach(() => {
  store.clear();
  store.set('cinny_user_id', '@a:x');
});

describe('composer drafts', () => {
  it('keeps a draft per composer and forgets it when cleared', () => {
    writeStoredDraft('!r', text('room'));
    writeStoredDraft('!r|thread|$t', text('thread'));
    expect(readStoredDraft('!r')).toEqual(text('room'));
    writeStoredDraft('!r');
    expect(readStoredDraft('!r')).toEqual([]);
    expect(readStoredDraftKeys()).toEqual(['!r|thread|$t']);
    writeStoredDraft('!r|thread|$t');
    expect(store.has(KEY)).toBe(false);
  });

  it('writes nothing after sign-out, and shows another account nothing', () => {
    writeStoredDraft('!r', text('mine'));
    store.set('cinny_user_id', '@b:x');
    expect(readStoredDraft('!r')).toEqual([]);
    store.clear();
    writeStoredDraft('!r', text('late flush'));
    expect(store.size).toBe(0);
  });

  it('drops the oldest drafts and the ones too long to keep', () => {
    for (let i = 0; i <= MAX_DRAFTS; i += 1) writeStoredDraft(`!${i}`, text('x'), i);
    expect(readStoredDraftKeys()).toHaveLength(MAX_DRAFTS);
    expect(readStoredDraft('!0')).toEqual([]);
    // What was stored before the text grew too long would be stale, so it goes too.
    writeStoredDraft('!5', text('x'.repeat(MAX_DRAFT_LENGTH)));
    expect(readStoredDraft('!5')).toEqual([]);
  });

  it('ignores stored data the editor could not open', () => {
    const drafts = {
      bad: { ts: 1, content: [{ type: 'paragraph' }] },
      worse: { ts: 1, content: [{ text: 'loose' }] },
      good: { ts: 1, content: text('ok') },
    };
    store.set(KEY, JSON.stringify({ version: 1, userId: '@a:x', drafts }));
    expect(readStoredDraftKeys()).toEqual(['good']);
    store.set(KEY, '{broken');
    expect(readStoredDraftKeys()).toEqual([]);
    store.set(KEY, JSON.stringify({ version: 2, userId: '@a:x', drafts }));
    expect(readStoredDraftKeys()).toEqual([]);
  });
});
