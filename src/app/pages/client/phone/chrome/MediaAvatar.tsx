import React, { ComponentProps } from 'react';
import { RoomAvatar } from '../../../../components/room-avatar';
import { UserAvatar } from '../../../../components/user-avatar';
import { useMediaSrc } from '../hooks/useMediaSrc';

/*
 * Cinny's avatars with the phone's picture loading: the access token travels with
 * authenticated media even where no service worker adds it (the Android WebView), and a
 * picture that is loading or fails shows the fallback (initials or a glyph), never a broken
 * image. The key starts a new image when the picture changes, so a past error does not stick.
 */

export function PhoneRoomAvatar({ src, ...props }: ComponentProps<typeof RoomAvatar>) {
  const picture = useMediaSrc(src);
  return <RoomAvatar key={picture} {...props} src={picture} />;
}

export function PhoneUserAvatar({ src, ...props }: ComponentProps<typeof UserAvatar>) {
  const picture = useMediaSrc(src);
  return <UserAvatar key={picture} {...props} src={picture} />;
}
