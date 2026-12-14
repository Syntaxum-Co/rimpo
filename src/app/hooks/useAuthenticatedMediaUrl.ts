import { useEffect, useState } from 'react';
import { loadMediaBlob, mediaNeedsToken } from '../utils/authenticatedMedia';

/**
 * The URL to put in an `<img>` for a media URL. Where Cinny's service worker adds the access
 * token, that is the URL itself, as before. Otherwise it is a blob URL of the picture fetched
 * with the token, revoked on unmount; undefined while it loads. If the fetch fails it is the
 * original URL again, so the image fails the usual way and its error fallback shows.
 */
export const useAuthenticatedMediaUrl = (src: string | undefined): string | undefined => {
  const direct = !src || !mediaNeedsToken(src);
  const [loaded, setLoaded] = useState<{ src: string; url?: string }>();

  useEffect(() => {
    if (direct || !src) return undefined;
    let current = true;
    let url: string | undefined;
    loadMediaBlob(src).then(
      (blob) => {
        if (!current) return;
        url = URL.createObjectURL(blob);
        setLoaded({ src, url });
      },
      () => {
        if (current) setLoaded({ src });
      }
    );
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [src, direct]);

  if (direct) return src;
  if (loaded?.src !== src) return undefined;
  return loaded.url ?? src;
};
