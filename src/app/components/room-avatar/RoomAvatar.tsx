import { JoinRule } from 'matrix-js-sdk';
import { AvatarFallback, AvatarImage, Icon, color } from 'folds';
import React, { ComponentProps, ReactEventHandler, ReactNode, forwardRef, useState } from 'react';
import { Icons } from '../../icons';
import * as css from './RoomAvatar.css';
import { getRoomIconSrc } from '../../utils/room';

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
  const [error, setError] = useState(false);

  const handleLoad: ReactEventHandler<HTMLImageElement> = (evt) => {
    evt.currentTarget.setAttribute('data-image-loaded', 'true');
  };

  if (!src || error) {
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
      src={src}
      alt={alt}
      onError={() => setError(true)}
      onLoad={handleLoad}
      draggable={false}
    />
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
