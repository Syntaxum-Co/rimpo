import { getFallbackSession, getFallbackSessionVersion } from '../state/sessions';

/** Authenticated media (Matrix 1.11): the server wants the access token on every request. */
const AUTH_MEDIA_PATH = '/_matrix/client/v1/media/';

/**
 * Whether the page has to add the access token to this request itself. On the web, Cinny's
 * service worker adds it to authenticated media requests. Where no worker controls the page
 * (the Android WebView, where Wry serves the bundled files to the page but not to a worker),
 * an `<img>` or `fetch` reaches the server without a token and gets a 401. The token only ever
 * goes to the homeserver's own media endpoints, as in the service worker.
 */
export const needsTokenFetch = (src: string, baseUrl: string, serviceWorker: boolean): boolean => {
  if (serviceWorker) return false;
  const prefix = baseUrl.replace(/\/+$/, '') + AUTH_MEDIA_PATH;
  return src.startsWith(prefix);
};

const serviceWorkerControls = (): boolean =>
  typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller;

type MediaSession = { baseUrl: string; accessToken: string };

// The stored session, read once and again only after it changes (this tab signs in or out, or
// another tab changes storage), not on every render of every avatar.
let remembered: { version: number; session?: MediaSession } | undefined;
if (typeof window !== 'undefined') {
  window.addEventListener('storage', () => {
    remembered = undefined;
  });
}

const mediaSession = (): MediaSession | undefined => {
  const version = getFallbackSessionVersion();
  if (remembered?.version !== version) {
    const session = getFallbackSession();
    remembered = {
      version,
      session: session && { baseUrl: session.baseUrl, accessToken: session.accessToken },
    };
  }
  return remembered.session;
};

/** The access token this request needs from the page, if any (same session as the worker's). */
const pageToken = (src: string): string | undefined => {
  if (serviceWorkerControls()) return undefined;
  const session = mediaSession();
  if (!session || !needsTokenFetch(src, session.baseUrl, false)) return undefined;
  return session.accessToken;
};

/** True when `src` cannot go straight into an `<img>` and must be fetched with the token. */
export const mediaNeedsToken = (src: string): boolean => pageToken(src) !== undefined;

/**
 * `fetch` for media URLs: adds the access token as a header when no service worker does.
 * Elsewhere it is a plain `fetch`, as before. With the token, redirects are not followed: the
 * header must only ever reach the homeserver, so a redirect is treated as a failure.
 */
export const fetchMedia = async (src: string, init: RequestInit = {}): Promise<Response> => {
  const token = pageToken(src);
  if (!token) return fetch(src, init);
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(src, { ...init, headers, redirect: 'manual' });
  if (response.type === 'opaqueredirect') throw new Error('Media request was redirected');
  return response;
};

/**
 * A least-recently-used map of pictures within a byte budget, so scrolling back does not fetch
 * a picture again. A picture above `maxEntryBytes` is not kept: it is shown, then let go.
 */
export class MediaBlobCache {
  private entries = new Map<string, Blob>();

  private total = 0;

  private readonly maxBytes: number;

  private readonly maxEntryBytes: number;

  constructor(maxBytes: number, maxEntryBytes: number) {
    this.maxBytes = maxBytes;
    this.maxEntryBytes = maxEntryBytes;
  }

  /** Bytes held now. */
  get bytes(): number {
    return this.total;
  }

  get(key: string): Blob | undefined {
    const blob = this.entries.get(key);
    if (blob) {
      this.entries.delete(key);
      this.entries.set(key, blob);
    }
    return blob;
  }

  /** Keeps the picture unless it is too large on its own; returns whether it was kept. */
  set(key: string, blob: Blob): boolean {
    this.delete(key);
    if (blob.size > this.maxEntryBytes) return false;
    this.entries.set(key, blob);
    this.total += blob.size;
    while (this.total > this.maxBytes) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.delete(oldest);
    }
    return true;
  }

  private delete(key: string): void {
    const blob = this.entries.get(key);
    if (!blob) return;
    this.entries.delete(key);
    this.total -= blob.size;
  }
}

// Keyed by the media URL, which carries the mxc and the thumbnail size. Full-size images and
// covers go through here too, hence a byte budget rather than a count.
const blobs = new MediaBlobCache(50 * 1024 * 1024, 8 * 1024 * 1024);
const pending = new Map<string, Promise<Blob>>();

/** The picture behind a media URL, fetched once (with the token) and kept for the session. */
export const loadMediaBlob = (src: string): Promise<Blob> => {
  const cached = blobs.get(src);
  if (cached) return Promise.resolve(cached);
  const inFlight = pending.get(src);
  if (inFlight) return inFlight;
  const request = fetchMedia(src)
    .then((response) => {
      if (!response.ok) throw new Error(`Media request failed (${response.status})`);
      return response.blob();
    })
    .then((blob) => {
      blobs.set(src, blob);
      return blob;
    })
    .finally(() => pending.delete(src));
  pending.set(src, request);
  return request;
};
