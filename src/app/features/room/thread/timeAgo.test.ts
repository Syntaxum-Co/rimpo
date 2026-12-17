import { describe, expect, it } from 'vitest';
import { timeAgo } from './timeAgo';

const NOW = Date.UTC(2026, 11, 17, 12);

describe('timeAgo', () => {
  it('keeps the short English forms', () => {
    expect(timeAgo(NOW - 10_000, NOW)).toBe('just now');
    expect(timeAgo(NOW - 5 * 60_000, NOW, 'en-US')).toBe('5 min ago');
    expect(timeAgo(NOW - 3 * 3_600_000, NOW)).toBe('3 h ago');
    expect(timeAgo(NOW - 2 * 86_400_000, NOW)).toBe('2 d ago');
  });

  it('speaks the interface language', () => {
    expect(timeAgo(NOW - 5 * 60_000, NOW, 'pt-BR')).toMatch(/^há 5 min/);
    expect(timeAgo(NOW - 10_000, NOW, 'pt-BR')).toBe('agora');
    expect(timeAgo(NOW - 3 * 3_600_000, NOW, 'de')).toMatch(/^vor 3 Std/);
  });
});
