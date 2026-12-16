import { describe, expect, it } from 'vitest';
import { lockPageZoom } from './pageZoom';

const BASE = 'width=device-width, initial-scale=1.0, viewport-fit=cover';

const fakeDocument = () => {
  const meta = { content: BASE } as HTMLMetaElement;
  const doc = { querySelector: () => meta } as unknown as Document;
  return { doc, meta };
};

describe('lockPageZoom', () => {
  it('turns zoom off and restores the tag on release', () => {
    const { doc, meta } = fakeDocument();
    const release = lockPageZoom(doc);
    expect(meta.content).toBe(`${BASE}, maximum-scale=1, user-scalable=no`);
    release();
    expect(meta.content).toBe(BASE);
  });

  it('keeps zoom off until the last of nested locks is released', () => {
    const { doc, meta } = fakeDocument();
    const first = lockPageZoom(doc);
    const second = lockPageZoom(doc);
    first();
    first();
    expect(meta.content).toContain('user-scalable=no');
    second();
    expect(meta.content).toBe(BASE);
  });

  it('does nothing without a viewport tag', () => {
    const doc = { querySelector: () => null } as unknown as Document;
    expect(() => lockPageZoom(doc)()).not.toThrow();
  });
});
