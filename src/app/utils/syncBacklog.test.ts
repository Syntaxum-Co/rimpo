import { describe, expect, it } from 'vitest';
import { SyncBacklog } from './syncBacklog';

describe('SyncBacklog', () => {
  it('drops what comes before the first sync', () => {
    const backlog = new SyncBacklog<string>(false);
    expect(backlog.accept('old', false)).toBe(false);
    expect(backlog.restored()).toEqual([]);
    expect(backlog.accept('new', true)).toBe(true);
  });

  it('keeps what comes while the connection is being restored', () => {
    const backlog = new SyncBacklog<string>(true);
    expect(backlog.accept('a', false)).toBe(false);
    expect(backlog.accept('b', false)).toBe(false);
    expect(backlog.restored()).toEqual(['a', 'b']);
    expect(backlog.restored()).toEqual([]);
  });
});
