import { describe, expect, it } from 'vitest';
import {
  entryKey,
  listEntries,
  resolveEntry,
  roomsForEntry,
  roomsInSpace,
  SpaceGraph,
} from './spaces';

const makeGraph = (
  top: string[],
  children: Record<string, string[]>,
  spaces: string[]
): SpaceGraph => ({
  topLevelSpaces: top,
  children: new Map(Object.entries(children)),
  isSpace: (id) => spaces.includes(id),
});

describe('roomsInSpace', () => {
  it('includes rooms from nested subspaces and excludes space ids', () => {
    const g = makeGraph(['!A'], { '!A': ['!r1', '!B'], '!B': ['!r2'] }, ['!A', '!B']);
    expect(roomsInSpace('!A', g)).toEqual(new Set(['!r1', '!r2']));
  });

  it('terminates on a cycle', () => {
    const g = makeGraph(['!A'], { '!A': ['!B', '!r1'], '!B': ['!A', '!r2'] }, ['!A', '!B']);
    expect(roomsInSpace('!A', g)).toEqual(new Set(['!r1', '!r2']));
  });
});

describe('listEntries', () => {
  const g = makeGraph(['!A', '!B'], { '!A': ['!r1'], '!B': ['!r2'] }, ['!A', '!B']);

  it('lists spaces, direct, then other when orphans exist', () => {
    const entries = listEntries(g, ['!r1', '!r2', '!dm', '!orphan'], new Set(['!dm']));
    expect(entries).toEqual([
      { kind: 'space', spaceId: '!A' },
      { kind: 'space', spaceId: '!B' },
      { kind: 'direct' },
      { kind: 'other' },
    ]);
  });

  it('with no spaces gives direct and other', () => {
    const none = makeGraph([], {}, []);
    expect(listEntries(none, ['!x', '!dm'], new Set(['!dm']))).toEqual([
      { kind: 'direct' },
      { kind: 'other' },
    ]);
  });

  it('omits other when every non-direct room is in a space', () => {
    expect(listEntries(g, ['!r1', '!dm'], new Set(['!dm']))).toEqual([
      { kind: 'space', spaceId: '!A' },
      { kind: 'space', spaceId: '!B' },
      { kind: 'direct' },
    ]);
  });
});

describe('roomsForEntry', () => {
  const g = makeGraph(['!A'], { '!A': ['!r1'] }, ['!A']);
  const rooms = ['!r1', '!dm', '!orphan'];
  const directs = new Set(['!dm']);

  it('returns the rooms for each kind', () => {
    expect(roomsForEntry({ kind: 'space', spaceId: '!A' }, g, rooms, directs)).toEqual(['!r1']);
    expect(roomsForEntry({ kind: 'direct' }, g, rooms, directs)).toEqual(['!dm']);
    expect(roomsForEntry({ kind: 'other' }, g, rooms, directs)).toEqual(['!orphan']);
  });
});

describe('resolveEntry', () => {
  const a = { kind: 'space', spaceId: '!A' } as const;
  const b = { kind: 'space', spaceId: '!B' } as const;
  const activity = (id: string) => (id === '!B' ? 10 : 1);

  it('keeps a saved space that still exists', () => {
    expect(resolveEntry(a, [a, b, { kind: 'direct' }], activity)).toEqual(a);
  });

  it('falls back to the most active space when saved is gone', () => {
    expect(
      resolveEntry({ kind: 'space', spaceId: '!gone' }, [a, b, { kind: 'direct' }], activity)
    ).toEqual(b);
  });

  it('falls back to other rooms when there are no spaces, as direct messages have a tab', () => {
    expect(resolveEntry(undefined, [{ kind: 'direct' }, { kind: 'other' }], activity)).toEqual({
      kind: 'other',
    });
  });

  it('falls back to direct when there are neither spaces nor other rooms', () => {
    expect(resolveEntry(undefined, [{ kind: 'direct' }], activity)).toEqual({ kind: 'direct' });
  });
});

describe('entryKey', () => {
  it('serialises entries', () => {
    expect(entryKey({ kind: 'space', spaceId: '!A' })).toBe('space:!A');
    expect(entryKey({ kind: 'direct' })).toBe('direct');
    expect(entryKey({ kind: 'other' })).toBe('other');
  });
});

describe('edge cases', () => {
  const a = { kind: 'space', spaceId: '!A' } as const;
  const b = { kind: 'space', spaceId: '!B' } as const;

  it('keeps entries order on an activity tie', () => {
    expect(resolveEntry(undefined, [a, b, { kind: 'direct' }], () => 5)).toEqual(a);
    expect(resolveEntry(undefined, [b, a, { kind: 'direct' }], () => 5)).toEqual(b);
  });

  it('puts a direct room that is also in a space only under direct', () => {
    const g = makeGraph(['!A'], { '!A': ['!dm', '!r1'] }, ['!A']);
    const rooms = ['!dm', '!r1'];
    const directs = new Set(['!dm']);
    expect(roomsForEntry(a, g, rooms, directs)).toEqual(['!r1']);
    expect(roomsForEntry({ kind: 'direct' }, g, rooms, directs)).toEqual(['!dm']);
    expect(roomsForEntry({ kind: 'other' }, g, rooms, directs)).toEqual([]);
    expect(listEntries(g, rooms, directs)).toEqual([a, { kind: 'direct' }]);
  });

  it('keeps a saved direct entry and falls back from a missing other', () => {
    const entries = [a, b, { kind: 'direct' } as const];
    const act = (id: string) => (id === '!B' ? 9 : 1);
    expect(resolveEntry({ kind: 'direct' }, entries, act)).toEqual({ kind: 'direct' });
    expect(resolveEntry({ kind: 'other' }, entries, act)).toEqual(b);
  });
});
