import { describe, expect, it } from 'vitest';
import { entryKey, SpaceEntry } from './data/spaces';
import { buildSpaceGraph } from './hooks/useSpaceGraph';
import { parseEntryKey } from './state';

describe('parseEntryKey', () => {
  it.each<SpaceEntry>([{ kind: 'space', spaceId: '!space:server' }, { kind: 'other' }])(
    'round-trips %o through entryKey',
    (entry) => {
      expect(parseEntryKey(entryKey(entry))).toEqual(entry);
    }
  );

  // "direct" was an entry before direct messages got their own tab.
  it.each([undefined, '', 'space:', 'unknown', 'direct'])('ignores %o', (key) => {
    expect(parseEntryKey(key)).toBeUndefined();
  });
});

describe('buildSpaceGraph', () => {
  it('inverts parents into children and keeps only parentless spaces at the top', () => {
    const spaces = new Set(['!a', '!b', '!sub']);
    const graph = buildSpaceGraph(
      ['!a', '!b', '!sub', '!r1', '!r2'],
      new Map([
        ['!sub', new Set(['!a'])],
        ['!r1', new Set(['!a', '!b'])],
        ['!r2', new Set(['!sub'])],
      ]),
      (id) => spaces.has(id)
    );
    expect(graph.topLevelSpaces).toEqual(['!a', '!b']);
    expect(graph.children.get('!a')).toEqual(['!sub', '!r1']);
    expect(graph.children.get('!b')).toEqual(['!r1']);
    expect(graph.children.get('!sub')).toEqual(['!r2']);
    expect(graph.isSpace('!sub')).toBe(true);
    expect(graph.isSpace('!r1')).toBe(false);
  });
});
