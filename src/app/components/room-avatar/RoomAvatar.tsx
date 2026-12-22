import { JoinRule } from 'matrix-js-sdk';
import { AvatarFallback, AvatarImage, Icon, color } from 'folds';
import React, { ComponentProps, ReactEventHandler, ReactNode, forwardRef, useState } from 'react';
import { Icons } from '../../icons';
import * as css from './RoomAvatar.css';
import colorMXID from '../../../util/colorMXID';
import { nameInitials } from '../../utils/common';
import { getRoomIconSrc } from '../../utils/room';
import { useAuthenticatedMediaUrl } from '../../hooks/useAuthenticatedMediaUrl';

type RoomAvatarProps = {
  // Kept so call sites stay unchanged; the fallback no longer derives its color from it.
  // eslint-disable-next-line react/no-unused-prop-types
  roomId: string;
  src?: string;
  alt?: string;
  renderFallback: () => ReactNode;
  /** Neutral surface fallback for places where the brand tint would be too loud. */
  neutral?: boolean;
};
export function RoomAvatar({ src, alt, renderFallback, neutral }: RoomAvatarProps) {
  // Carries the access token where no service worker adds it; an error is per picture.
  const url = useAuthenticatedMediaUrl(src);
  const [failed, setFailed] = useState<string>();

  const handleLoad: ReactEventHandler<HTMLImageElement> = (evt) => {
    evt.currentTarget.setAttribute('data-image-loaded', 'true');
  };

  if (!url || failed === url) {
    return (
      <AvatarFallback
        style={
          neutral
            ? {
                backgroundColor: color.SurfaceVariant.Container,
                color: color.SurfaceVariant.OnContainer,
              }
            : { backgroundColor: color.Primary.Container, color: color.Primary.OnContainer }
        }
        className={css.RoomAvatar}
      >
        {renderFallback()}
      </AvatarFallback>
    );
  }

  return (
    <AvatarImage
      className={css.RoomAvatar}
      src={url}
      alt={alt}
      onError={() => setFailed(url)}
      onLoad={handleLoad}
      draggable={false}
    />
  );
}

/** A room without a picture: its initial on its own color, the same on phone and desktop. */
export function TintedInitials({ id, name }: { id: string; name: string }) {
  return (
    <span className={css.Tint} style={{ ['--room-hue' as string]: colorMXID(id) }}>
      {nameInitials(name)}
    </span>
  );
}

export const RoomIcon = forwardRef<
  SVGSVGElement,
  Omit<ComponentProps<typeof Icon>, 'src'> & {
    joinRule?: JoinRule;
    roomType?: string;
  }
>(({ joinRule, roomType, ...props }, ref) => (
  <Icon src={getRoomIconSrc(Icons, roomType, joinRule)} {...props} ref={ref} />
));
