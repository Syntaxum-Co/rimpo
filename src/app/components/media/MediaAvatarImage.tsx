import React, { ComponentProps } from 'react';
import { AvatarImage } from 'folds';
import { useAuthenticatedMediaUrl } from '../../hooks/useAuthenticatedMediaUrl';

/** folds' `AvatarImage` for Matrix media, with the token fallback of `MediaImg`. */
export function MediaAvatarImage({ src, ...props }: ComponentProps<typeof AvatarImage>) {
  const url = useAuthenticatedMediaUrl(src);
  return <AvatarImage {...props} src={url} />;
}
