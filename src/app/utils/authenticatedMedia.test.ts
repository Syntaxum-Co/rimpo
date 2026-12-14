import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getFallbackSession } from '../state/sessions';
import { MediaBlobCache, fetchMedia, needsTokenFetch } from './authenticatedMedia';

vi.mock('../state/sessions', () => {
  let version = 0;
  return {
    getFallbackSession: vi.fn(() => ({
      baseUrl: 'https://matrix.example.org',
      userId: '@me:example.org',
      deviceId: 'DEVICE',
      accessToken: 'secret-token',
    })),
    getFallbackSessionVersion: () => version,
    bumpVersion: () => {
      version += 1;
    },
  };
});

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
  const blob = (bytes: number) => new Blob([new Uint8Array(bytes)]);

  it('keeps the most recently used pictures within its byte budget', () => {
    const cache = new MediaBlobCache(100, 80);
    const a = blob(40);
    cache.set('a', a);
    cache.set('b', blob(40));
    expect(cache.get('a')).toBe(a); // a is now the most recent
    cache.set('c', blob(40)); // 120 bytes: b, the least recent, goes
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(a);
    expect(cache.get('c')).toBeDefined();
    expect(cache.bytes).toBe(80);
  });

  it('evicts as many pictures as a large one needs', () => {
    const cache = new MediaBlobCache(100, 80);
    cache.set('a', blob(30));
    cache.set('b', blob(30));
    cache.set('c', blob(30));
    cache.set('d', blob(5));
    cache.set('big', blob(75)); // 170 bytes: a, b and c go, oldest first
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBeUndefined();
    expect(cache.get('d')).toBeDefined();
    expect(cache.get('big')).toBeDefined();
    expect(cache.bytes).toBe(80);
  });

  it('does not keep a picture above the single-entry limit', () => {
    const cache = new MediaBlobCache(100, 80);
    cache.set('a', blob(30));
    expect(cache.set('huge', blob(81))).toBe(false);
    expect(cache.get('huge')).toBeUndefined();
    expect(cache.get('a')).toBeDefined();
    expect(cache.bytes).toBe(30);
  });

  it('replaces an entry without counting it twice', () => {
    const cache = new MediaBlobCache(100, 80);
    cache.set('a', blob(30));
    cache.set('a', blob(50));
    expect(cache.bytes).toBe(50);
  });
});

describe('fetchMedia', () => {
  const fetchSpy = vi.fn(async () => new Response('x'));

  beforeEach(() => {
    fetchSpy.mockClear();
    vi.mocked(getFallbackSession).mockClear();
    vi.stubGlobal('fetch', fetchSpy);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the token in a header, without following redirects', async () => {
    await fetchMedia(thumbnail);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(thumbnail);
    expect(url).not.toContain('secret-token');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer secret-token');
    expect(init.redirect).toBe('manual');
  });

  it('rejects a redirect instead of trusting it', async () => {
    fetchSpy.mockImplementationOnce(
      async () => ({ type: 'opaqueredirect', ok: false, status: 0 } as unknown as Response)
    );
    await expect(fetchMedia(thumbnail)).rejects.toThrow(/redirect/i);
  });

  it('leaves other URLs as a plain fetch', async () => {
    await fetchMedia('https://elsewhere.example.com/picture.png', { method: 'GET' });
    const [, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init?.headers).get('Authorization')).toBeNull();
    expect(init?.redirect).toBeUndefined();
  });

  it('reads the stored session once until it changes', async () => {
    await fetchMedia(thumbnail);
    await fetchMedia(thumbnail);
    await fetchMedia(thumbnail);
    const reads = vi.mocked(getFallbackSession).mock.calls.length;
    expect(reads).toBeLessThanOrEqual(1);
    const sessions = (await import('../state/sessions')) as unknown as { bumpVersion: () => void };
    sessions.bumpVersion();
    await fetchMedia(thumbnail);
    expect(vi.mocked(getFallbackSession).mock.calls.length).toBe(reads + 1);
  });
});
