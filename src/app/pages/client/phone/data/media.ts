/** Authenticated media (Matrix 1.11): the server wants the access token on every request. */
const AUTH_MEDIA_PATH = '/_matrix/client/v1/media/';

/**
 * Whether the page has to fetch this picture with the access token itself. On the web,
 * Cinny's service worker adds the token to authenticated media requests. In the Android
 * WebView no worker controls the page (Wry serves the bundled files to the page, not to a
 * worker), so an `<img>` there reaches the server without a token and gets a 401. The token
 * only ever goes to the homeserver's own media endpoints, as in the service worker.
 */
export const needsTokenFetch = (src: string, baseUrl: string, serviceWorker: boolean): boolean => {
  if (serviceWorker) return false;
  const prefix = baseUrl.replace(/\/+$/, '') + AUTH_MEDIA_PATH;
  return src.startsWith(prefix);
};
