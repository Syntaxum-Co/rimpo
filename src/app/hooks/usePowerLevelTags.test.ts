import { describe, expect, it } from 'vitest';
import { getPowerLevelTag } from './usePowerLevelTags';

describe('getPowerLevelTag', () => {
  // A room whose power levels never name 100: its creator is above all levels.
  const tags = { 50: { name: 'Moderator' }, 0: { name: 'Member' } };

  it('calls the usual levels by their names, though nobody has them', () => {
    expect(getPowerLevelTag(tags, 100).name).toBe('Admin');
    expect(getPowerLevelTag(tags, 50).name).toBe('Moderator');
  });

  it('keeps the name a room gives, and numbers an unusual level', () => {
    expect(getPowerLevelTag({ ...tags, 100: { name: 'Captain' } }, 100).name).toBe('Captain');
    expect(getPowerLevelTag(tags, 60).name).toBe('Moderator 60');
  });
});
