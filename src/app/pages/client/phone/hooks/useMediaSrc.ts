import { useEffect, useState } from 'react';
import { MatrixClient } from 'matrix-js-sdk';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { needsTokenFetch } from '../data/media';

// One fetch per picture for the session: rows, headers and sheets share avatars. Failures are
// dropped so a later mount (after the network is back) tries again.
const pictures = new Map<string, Promise<string | undefined>>();

const fetchWithToken = (mx: MatrixClient, src: string): Promise<string | undefined> => {
  const cached = pictures.get(src);
  if (cached) return cached;
  const token = mx.getAccessToken();
  const picture = fetch(src, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    .then(async (response) => {
      if (!response.ok) throw new Error(String(response.status));
      return URL.createObjectURL(await response.blob());
    })
    .catch(() => {
      pictures.delete(src);
      return undefined;
    });
  pictures.set(src, picture);
  return picture;
};

const serviceWorkerControls = (): boolean =>
  typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller;

/**
 * The picture to put in an `<img>`: the media URL itself where Cinny's service worker adds the
 * access token, otherwise a blob URL fetched with the token. Undefined while it loads or when
 * it fails, so avatars show their initials instead of a broken image.
 */
export const useMediaSrc = (src: string | undefined): string | undefined => {
  const mx = useMatrixClient();
  const direct = !src || !needsTokenFetch(src, mx.baseUrl, serviceWorkerControls());
  const [loaded, setLoaded] = useState<{ src: string; url?: string }>();

  useEffect(() => {
    if (direct || !src) return undefined;
    let current = true;
    fetchWithToken(mx, src).then((url) => {
      if (current) setLoaded({ src, url });
    });
    return () => {
      current = false;
    };
  }, [mx, src, direct]);

  if (direct) return src;
  return loaded?.src === src ? loaded.url : undefined;
};
