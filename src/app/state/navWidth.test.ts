import { beforeAll, describe, expect, it, vi } from 'vitest';

describe('navWidth', () => {
  beforeAll(() => {
    vi.stubGlobal('localStorage', { getItem: () => null });
  });

  it('keeps a dragged width within its limits', async () => {
    const { clampNavWidth, NAV_WIDTH_MAX, NAV_WIDTH_MIN } = await import('./navWidth');
    expect(clampNavWidth(10)).toBe(NAV_WIDTH_MIN);
    expect(clampNavWidth(5000)).toBe(NAV_WIDTH_MAX);
    expect(clampNavWidth(260.4)).toBe(260);
  });

  it('falls back to the default for a missing or damaged stored width', async () => {
    const { parseNavWidth, NAV_WIDTH_MAX } = await import('./navWidth');
    expect(parseNavWidth(undefined)).toBeUndefined();
    expect(parseNavWidth('wide')).toBeUndefined();
    expect(parseNavWidth(null)).toBeUndefined();
    expect(parseNavWidth(9999)).toBe(NAV_WIDTH_MAX);
  });
});
