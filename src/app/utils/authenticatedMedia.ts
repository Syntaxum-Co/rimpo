import { getFallbackSession } from '../state/sessions';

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

/** The access token this request needs from the page, if any (same session as the worker's). */
const pageToken = (src: string): string | undefined => {
  if (serviceWorkerControls()) return undefined;
  const session = getFallbackSession();
  if (!session || !needsTokenFetch(src, session.baseUrl, false)) return undefined;
  return session.accessToken;
};

/** True when `src` cannot go straight into an `<img>` and must be fetched with the token. */
export const mediaNeedsToken = (src: string): boolean => pageToken(src) !== undefined;

/**
 * `fetch` for media URLs: adds the access token as a header when no service worker does.
 * Elsewhere it is a plain `fetch`, as before.
 */
export const fetchMedia = (src: string, init: RequestInit = {}): Promise<Response> => {
  const token = pageToken(src);
  if (!token) return fetch(src, init);
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(src, { ...init, headers });
};

/** A small least-recently-used map, so scrolling back does not fetch a picture again. */
export class MediaBlobCache {
  private entries = new Map<string, Blob>();

  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
  }

  get(key: string): Blob | undefined {
    const blob = this.entries.get(key);
    if (blob) {
      this.entries.delete(key);
      this.entries.set(key, blob);
    }
    return blob;
  }

  set(key: string, blob: Blob): void {
    this.entries.delete(key);
    this.entries.set(key, blob);
    while (this.entries.size > this.limit) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }
}

// Keyed by the media URL, which carries the mxc and the thumbnail size.
const blobs = new MediaBlobCache(300);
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
