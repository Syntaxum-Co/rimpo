import { describe, expect, it } from 'vitest';
import { matchesLabel, switcherGroups } from './items';

const kindOf = (id: string) => {
  if (id.startsWith('d')) return 'direct' as const;
  return id.startsWith('s') ? ('spaces' as const) : ('rooms' as const);
};

describe('matchesLabel', () => {
  it('matches the start of words, in any order and without accents', () => {
    expect(matchesLabel('Create room', 'cre')).toBe(true);
    expect(matchesLabel('Create room', 'room cr')).toBe(true);
    expect(matchesLabel('Abrir configurações', 'configuracoes')).toBe(true);
    expect(matchesLabel('Create room', 'oom')).toBe(false);
    expect(matchesLabel('Create room', '  ')).toBe(false);
  });
});

describe('switcherGroups', () => {
  it('starts with recent conversations, then actions', () => {
    const groups = switcherGroups({ recent: ['r1', 'd1'], actions: ['room'], kindOf });
    expect(groups.map((group) => group.section)).toEqual(['recent', 'actions']);
  });

  it('groups results by kind, the best match first', () => {
    const groups = switcherGroups({
      results: ['d1', 'r1', 'd2', 's1'],
      recent: ['r9'],
      actions: [],
      kindOf,
    });
    expect(groups.map((group) => [group.section, group.items.length])).toEqual([
      ['direct', 2],
      ['rooms', 1],
      ['spaces', 1],
    ]);
  });

  it('is empty when nothing matches', () => {
    expect(switcherGroups({ results: [], recent: ['r1'], actions: [], kindOf })).toEqual([]);
  });
});
