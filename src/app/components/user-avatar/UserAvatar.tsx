import { AvatarFallback, AvatarImage, color } from 'folds';
import React, { ReactEventHandler, ReactNode, useState } from 'react';
import classNames from 'classnames';
import * as css from './UserAvatar.css';
import colorMXID from '../../../util/colorMXID';
import { useAuthenticatedMediaUrl } from '../../hooks/useAuthenticatedMediaUrl';
import { nameInitials } from '../../utils/common';
import { getMxIdLocalPart } from '../../utils/matrix';

type UserAvatarProps = {
  className?: string;
  userId: string;
  src?: string;
  alt?: string;
  /** Without one, a person with no picture shows their initial, as on phones. */
  renderFallback?: () => ReactNode;
};

/** The first letter of a person's name, sized to whatever avatar holds it. */
export function UserInitial({ name }: { name: string }) {
  return <span className={css.UserInitial}>{nameInitials(name.replace(/^@/, ''))}</span>;
}

export function UserAvatar({ className, userId, src, alt, renderFallback }: UserAvatarProps) {
  // Carries the access token where no service worker adds it; an error is per picture.
  const url = useAuthenticatedMediaUrl(src);
  const [failed, setFailed] = useState<string>();

  const handleLoad: ReactEventHandler<HTMLImageElement> = (evt) => {
    evt.currentTarget.setAttribute('data-image-loaded', 'true');
  };

  if (!url || failed === url) {
    return (
      <AvatarFallback
        style={{ backgroundColor: colorMXID(userId), color: color.Surface.Container }}
        className={classNames(css.UserAvatar, css.UserAvatarFallback, className)}
      >
        {renderFallback ? (
          renderFallback()
        ) : (
          <UserInitial name={alt || getMxIdLocalPart(userId) || userId} />
        )}
      </AvatarFallback>
    );
  }

  return (
    <AvatarImage
      className={classNames(css.UserAvatar, className)}
      src={url}
      alt={alt}
      onError={() => setFailed(url)}
      onLoad={handleLoad}
      draggable={false}
    />
  );
}
