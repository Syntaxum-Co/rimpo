import React, { ReactNode } from 'react';
import { Icon, IconSrc } from 'folds';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useUserProfile } from '../../../../hooks/useUserProfile';
import {
  useSecretStorageDefaultKeyId,
  useSecretStorageKeyContent,
} from '../../../../hooks/useSecretStorage';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../../utils/matrix';
import { nameInitials } from '../../../../utils/common';
import { UserAvatar } from '../../../../components/user-avatar';
import { ListRow } from '../chrome';
import { ownProfileName } from '../data/settings';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import * as css from './settings.css';

export type OwnProfile = {
  userId: string;
  displayName: string;
  /** The profile's own name, if set (the display name falls back to the localpart). */
  savedName?: string;
  avatarMxc?: string;
  avatarSrc?: string;
};

export const useOwnProfile = (): OwnProfile => {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const userId = mx.getSafeUserId();
  const profile = useUserProfile(userId);
  const savedName = ownProfileName(userId, profile.displayName);
  return {
    userId,
    displayName: savedName || getMxIdLocalPart(userId) || userId,
    savedName,
    avatarMxc: profile.avatarUrl,
    avatarSrc: profile.avatarUrl
      ? mxcUrlToHttp(mx, profile.avatarUrl, authenticated, 192, 192, 'crop') ?? undefined
      : undefined,
  };
};

/** The account's round picture, or its initials. */
export function ProfilePicture({ profile, size }: { profile: OwnProfile; size: 64 | 96 }) {
  return (
    <PhoneAvatar size={size} shape="circle">
      <UserAvatar
        userId={profile.userId}
        src={profile.avatarSrc}
        renderFallback={() => nameInitials(profile.displayName)}
      />
    </PhoneAvatar>
  );
}

export function RowIcon({ src, critical }: { src: IconSrc; critical?: boolean }) {
  return (
    <span className={critical ? css.rowIconCritical : css.rowIcon}>
      <Icon src={src} size="200" />
    </span>
  );
}

/** A settings row: leading icon, title, one-line summary, and a chevron when it opens a screen. */
export function SettingsRow({
  icon,
  title,
  summary,
  critical,
  external,
  onClick,
}: {
  icon: IconSrc;
  title: string;
  summary?: ReactNode;
  critical?: boolean;
  /** Opens a page outside the app: an external-link mark instead of the chevron. */
  external?: boolean;
  onClick: () => void;
}) {
  return (
    <ListRow
      leading={<RowIcon src={icon} critical={critical} />}
      title={critical ? <span className={css.critical}>{title}</span> : title}
      subtitle={summary}
      trailing={
        !critical && (
          <span className={css.chevron}>
            <Icon src={external ? Icons.External : Icons.ChevronRight} size="200" />
          </span>
        )
      }
      height={critical ? 56 : 72}
      onClick={onClick}
    />
  );
}

/** A summary in the warning color, icon and text; never a filled block. */
export function WarningSummary({ children }: { children: ReactNode }) {
  return (
    <span className={css.rowWarning}>
      <Icon src={Icons.Warning} size="50" aria-hidden />
      <span className={css.statusText}>{children}</span>
    </span>
  );
}

/** A summary with a mint check. */
export function GoodSummary({ children }: { children: ReactNode }) {
  return (
    <span className={css.rowGood}>
      <span className={css.rowGoodIcon}>
        <Icon src={Icons.Check} size="50" aria-hidden />
      </span>
      <span className={css.statusText}>{children}</span>
    </span>
  );
}

/** Whether secret storage really holds a recovery key (its default key and that key's content). */
export const useHasRecoveryKey = (): boolean => {
  const keyId = useSecretStorageDefaultKeyId();
  const keyContent = useSecretStorageKeyContent(keyId ?? '');
  return !!keyId && !!keyContent;
};
