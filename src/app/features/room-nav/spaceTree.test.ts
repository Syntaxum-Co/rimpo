import { describe, expect, it } from 'vitest';
import { childrenBySpace, spaceTree } from './spaceTree';

describe('spaceTree', () => {
  it('puts nested spaces right after their parent, one step deeper', () => {
    const children = childrenBySpace(
      new Map([
        ['design', new Set(['company'])],
        ['brand', new Set(['design'])],
        ['ops', new Set(['company'])],
      ])
    );
    expect(spaceTree('company', (id) => children.get(id) ?? [])).toEqual([
      { id: 'company', depth: 0 },
      { id: 'design', depth: 1 },
      { id: 'brand', depth: 2 },
      { id: 'ops', depth: 1 },
    ]);
  });

  it('ends when spaces contain each other', () => {
    const children: Record<string, string[]> = { a: ['b'], b: ['a', 'b'] };
    expect(spaceTree('a', (id) => children[id]).map(({ id }) => id)).toEqual(['a', 'b']);
  });
});
