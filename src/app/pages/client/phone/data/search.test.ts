import { describe, expect, it } from 'vitest';
import {
  addRecentSearch,
  dedupeByTarget,
  groupByRoom,
  highlightTerms,
  parseRecentSearches,
  RECENT_SEARCHES_MAX,
  resultTarget,
  snippetParts,
} from './search';

describe('addRecentSearch (the recent searches store)', () => {
  it('puts the newest search first', () => {
    expect(addRecentSearch(['older', 'oldest'], 'newest')).toEqual(['newest', 'older', 'oldest']);
  });

  it('moves a repeated search to the top instead of keeping two', () => {
    expect(addRecentSearch(['a', 'b', 'c'], 'c')).toEqual(['c', 'a', 'b']);
  });

  it('treats searches that differ only in case or outer spaces as the same', () => {
    expect(addRecentSearch(['Hello Phone', 'other'], '  hello phone ')).toEqual([
      'hello phone',
      'other',
    ]);
  });

  it('keeps the last 8 searches', () => {
    const recent = Array.from({ length: RECENT_SEARCHES_MAX }, (_, i) => `term ${i}`);
    const next = addRecentSearch(recent, 'new');
    expect(RECENT_SEARCHES_MAX).toBe(8);
    expect(next).toHaveLength(8);
    expect(next[0]).toBe('new');
    expect(next).not.toContain('term 7');
  });

  it('ignores blank searches', () => {
    const recent = ['a'];
    expect(addRecentSearch(recent, '   ')).toBe(recent);
  });
});

describe('parseRecentSearches (what local storage held)', () => {
  it('keeps the strings, deduplicated and capped', () => {
    expect(parseRecentSearches(['a', 2, 'A', ' ', null, 'b'])).toEqual(['a', 'b']);
    expect(parseRecentSearches(Array.from({ length: 12 }, (_, i) => `t${i}`))).toHaveLength(8);
  });

  it('reads anything else as no searches', () => {
    expect(parseRecentSearches(undefined)).toEqual([]);
    expect(parseRecentSearches('hello')).toEqual([]);
    expect(parseRecentSearches({ 0: 'a' })).toEqual([]);
  });
});

describe('highlightTerms', () => {
  it("adds the query's words to the server's highlights, once each", () => {
    expect(highlightTerms(['hello'], 'Hello  phone')).toEqual(['hello', 'phone']);
  });

  it("skips the query's 1-2 letter words when the server sent highlights", () => {
    expect(highlightTerms(['release'], 'a release of the app')).toEqual(['release', 'the', 'app']);
    expect(highlightTerms(['release'], 'is it ok')).toEqual(['release']);
  });

  it('uses the words alone when the server sends no highlights (SQLite)', () => {
    expect(highlightTerms([], 'release notes')).toEqual(['release', 'notes']);
  });
});

describe('snippetParts', () => {
  const text = (parts: Array<{ text: string }>) => parts.map((part) => part.text).join('');

  it('marks every match, whatever its case', () => {
    expect(snippetParts('Hello phone, hello', ['hello'])).toEqual([
      { text: 'Hello', match: true },
      { text: ' phone, ', match: false },
      { text: 'hello', match: true },
    ]);
  });

  it('marks nothing without terms', () => {
    expect(snippetParts('plain text', [])).toEqual([{ text: 'plain text', match: false }]);
  });

  it('treats terms as text, not patterns', () => {
    expect(snippetParts('costs $5 (a.b)', ['(a.b)'])).toEqual([
      { text: 'costs $5 ', match: false },
      { text: '(a.b)', match: true },
    ]);
  });

  it('collapses line breaks so the snippet reads as one line', () => {
    expect(text(snippetParts('one\n\ntwo   three', []))).toBe('one two three');
  });

  it('starts near a match that sits deep in a long message', () => {
    const long = `${'word '.repeat(40)}the needle is here`;
    const parts = snippetParts(long, ['needle']);
    const shown = text(parts);
    expect(shown.startsWith('…')).toBe(true);
    expect(shown.length).toBeLessThan(long.length);
    expect(parts.some((part) => part.match && part.text === 'needle')).toBe(true);
  });
});

describe('resultTarget', () => {
  it('opens a plain message where it is', () => {
    expect(resultTarget('$e', { body: 'hi' })).toEqual({ eventId: '$e' });
  });

  it('opens a thread reply in its thread', () => {
    expect(
      resultTarget('$reply', {
        body: 'hi',
        'm.relates_to': { rel_type: 'm.thread', event_id: '$root' },
      })
    ).toEqual({ eventId: '$reply', threadRootId: '$root' });
  });

  it('opens the original message of an edit', () => {
    expect(
      resultTarget('$edit', {
        body: '* hi',
        'm.relates_to': { rel_type: 'm.replace', event_id: '$original' },
      })
    ).toEqual({ eventId: '$original' });
  });
});

describe('groupByRoom', () => {
  it('joins the groups of every page per room, in the order rooms first appear', () => {
    expect(
      groupByRoom([
        { roomId: '!a', items: [1, 2] },
        { roomId: '!b', items: [3] },
        { roomId: '!a', items: [4] },
      ])
    ).toEqual([
      { roomId: '!a', items: [1, 2, 4] },
      { roomId: '!b', items: [3] },
    ]);
  });
});

describe('dedupeByTarget', () => {
  it('keeps one row per message an edit and its original open', () => {
    const items = [
      { id: '$edit', opens: '$original' },
      { id: '$other', opens: '$other' },
      { id: '$original', opens: '$original' },
    ];
    expect(dedupeByTarget(items, (item) => item.opens).map((item) => item.id)).toEqual([
      '$edit',
      '$other',
    ]);
  });
});
