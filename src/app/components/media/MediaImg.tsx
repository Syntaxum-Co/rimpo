import React, { ImgHTMLAttributes, forwardRef } from 'react';
import { useAuthenticatedMediaUrl } from '../../hooks/useAuthenticatedMediaUrl';

/**
 * An `<img>` for Matrix media: it carries the access token where no service worker adds it
 * (see `useAuthenticatedMediaUrl`), and is a plain `<img>` everywhere else.
 */
export const MediaImg = forwardRef<HTMLImageElement, ImgHTMLAttributes<HTMLImageElement>>(
  ({ src, alt, ...props }, ref) => {
    const url = useAuthenticatedMediaUrl(src);
    return <img alt={alt} {...props} src={url} ref={ref} />;
  }
);
