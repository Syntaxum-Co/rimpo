import { describe, expect, it } from 'vitest';
import { MediaBlobCache, needsTokenFetch } from './authenticatedMedia';

const base = 'https://matrix.example.org';
const thumbnail = `${base}/_matrix/client/v1/media/thumbnail/example.org/abc?width=96&height=96`;

describe('needsTokenFetch', () => {
  it('fetches authenticated media with the token when no service worker adds it', () => {
    expect(needsTokenFetch(thumbnail, base, false)).toBe(true);
    expect(needsTokenFetch(thumbnail, `${base}/`, false)).toBe(true);
  });

  it('leaves the request to the service worker when one controls the page', () => {
    expect(needsTokenFetch(thumbnail, base, true)).toBe(false);
  });

  it('never sends the token to another server or path', () => {
    expect(
      needsTokenFetch('https://evil.example.com/_matrix/client/v1/media/download/x/y', base, false)
    ).toBe(false);
    expect(
      needsTokenFetch(`${base}.evil.com/_matrix/client/v1/media/download/x/y`, base, false)
    ).toBe(false);
    expect(needsTokenFetch(`${base}/_matrix/media/v3/thumbnail/x/y`, base, false)).toBe(false);
  });

  it('keeps a homeserver under a path prefix', () => {
    const prefixed = 'https://example.org/matrix';
    expect(
      needsTokenFetch(`${prefixed}/_matrix/client/v1/media/download/x/y`, prefixed, false)
    ).toBe(true);
    expect(
      needsTokenFetch('https://example.org/_matrix/client/v1/media/download/x/y', prefixed, false)
    ).toBe(false);
  });

  it('leaves local pictures alone', () => {
    expect(needsTokenFetch('blob:https://tauri.localhost/1', base, false)).toBe(false);
    expect(needsTokenFetch('data:image/png;base64,AAAA', base, false)).toBe(false);
  });
});

describe('MediaBlobCache', () => {
  const blob = (text: string) => new Blob([text]);

  it('keeps the most recently used pictures up to its limit', () => {
    const cache = new MediaBlobCache(2);
    const a = blob('a');
    cache.set('a', a);
    cache.set('b', blob('b'));
    expect(cache.get('a')).toBe(a); // a is now the most recent
    cache.set('c', blob('c'));
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(a);
    expect(cache.get('c')).toBeDefined();
  });
});
