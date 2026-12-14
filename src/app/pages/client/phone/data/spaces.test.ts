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

  it('lists spaces, then other when orphans exist; direct messages have their own tab', () => {
    const entries = listEntries(g, ['!r1', '!r2', '!dm', '!orphan'], new Set(['!dm']));
    expect(entries).toEqual([
      { kind: 'space', spaceId: '!A' },
      { kind: 'space', spaceId: '!B' },
      { kind: 'other' },
    ]);
  });

  it('with no spaces always gives other, even with nothing in it', () => {
    const none = makeGraph([], {}, []);
    expect(listEntries(none, ['!x', '!dm'], new Set(['!dm']))).toEqual([{ kind: 'other' }]);
    expect(listEntries(none, ['!dm'], new Set(['!dm']))).toEqual([{ kind: 'other' }]);
  });

  it('omits other when every non-direct room is in a space', () => {
    expect(listEntries(g, ['!r1', '!dm'], new Set(['!dm']))).toEqual([
      { kind: 'space', spaceId: '!A' },
      { kind: 'space', spaceId: '!B' },
    ]);
  });
});

describe('roomsForEntry', () => {
  const g = makeGraph(['!A'], { '!A': ['!r1'] }, ['!A']);
  const rooms = ['!r1', '!dm', '!orphan'];
  const directs = new Set(['!dm']);

  it('returns the rooms for each kind, never direct messages', () => {
    expect(roomsForEntry({ kind: 'space', spaceId: '!A' }, g, rooms, directs)).toEqual(['!r1']);
    expect(roomsForEntry({ kind: 'other' }, g, rooms, directs)).toEqual(['!orphan']);
  });
});

describe('resolveEntry', () => {
  const a = { kind: 'space', spaceId: '!A' } as const;
  const b = { kind: 'space', spaceId: '!B' } as const;
  const activity = (id: string) => (id === '!B' ? 10 : 1);

  it('keeps a saved space that still exists', () => {
    expect(resolveEntry(a, [a, b], activity)).toEqual(a);
  });

  it('falls back to the most active space when saved is gone', () => {
    expect(resolveEntry({ kind: 'space', spaceId: '!gone' }, [a, b], activity)).toEqual(b);
  });

  it('falls back to other rooms when there are no spaces', () => {
    expect(resolveEntry(undefined, [{ kind: 'other' }], activity)).toEqual({ kind: 'other' });
    expect(resolveEntry(undefined, [], activity)).toEqual({ kind: 'other' });
  });
});

describe('entryKey', () => {
  it('serialises entries', () => {
    expect(entryKey({ kind: 'space', spaceId: '!A' })).toBe('space:!A');
    expect(entryKey({ kind: 'other' })).toBe('other');
  });
});

describe('edge cases', () => {
  const a = { kind: 'space', spaceId: '!A' } as const;
  const b = { kind: 'space', spaceId: '!B' } as const;

  it('keeps entries order on an activity tie', () => {
    expect(resolveEntry(undefined, [a, b], () => 5)).toEqual(a);
    expect(resolveEntry(undefined, [b, a], () => 5)).toEqual(b);
  });

  it('leaves a direct room that is also in a space out of the space', () => {
    const g = makeGraph(['!A'], { '!A': ['!dm', '!r1'] }, ['!A']);
    const rooms = ['!dm', '!r1'];
    const directs = new Set(['!dm']);
    expect(roomsForEntry(a, g, rooms, directs)).toEqual(['!r1']);
    expect(roomsForEntry({ kind: 'other' }, g, rooms, directs)).toEqual([]);
    expect(listEntries(g, rooms, directs)).toEqual([a]);
  });

  it('falls back from a missing other to the most active space', () => {
    const act = (id: string) => (id === '!B' ? 9 : 1);
    expect(resolveEntry({ kind: 'other' }, [a, b], act)).toEqual(b);
  });
});
