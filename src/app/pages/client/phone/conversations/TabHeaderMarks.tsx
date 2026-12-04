import React from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { workspaceNavTheme } from '../../../../../colors.css';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useUserProfile } from '../../../../hooks/useUserProfile';
import { mxcUrlToHttp } from '../../../../utils/matrix';
import { getRoomAvatarUrl } from '../../../../utils/room';
import { nameInitials } from '../../../../utils/common';
import { UserAvatar } from '../../../../components/user-avatar';
import { getSettingsPath } from '../../../pathUtils';
import { useRipple } from '../chrome';
import { SpaceEntry } from '../data/spaces';
import { useEntryName } from './SpaceSwitcherSheet';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import * as css from './conversations.css';

/** The tab-root header's own avatar (right): opens profile and settings. */
export function OwnAvatar() {
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const authenticated = useMediaAuthentication();
  const userId = mx.getSafeUserId();
  const profile = useUserProfile(userId);
  const { ref, onPointerDown } = useRipple<HTMLButtonElement>();
  const src = profile.avatarUrl
    ? mxcUrlToHttp(mx, profile.avatarUrl, authenticated, 96, 96, 'crop') ?? undefined
    : undefined;
  return (
    <button
      ref={ref}
      type="button"
      className={css.ownAvatarButton}
      aria-label={t('Phone.conversations.profile')}
      onPointerDown={onPointerDown}
      onClick={() => navigate(getSettingsPath())}
    >
      <PhoneAvatar size={32} shape="circle">
        <UserAvatar
          userId={userId}
          src={src}
          renderFallback={() => nameInitials(profile.displayName ?? userId.slice(1))}
        />
      </PhoneAvatar>
    </button>
  );
}

/** The current entry's 36 dp petrol tile: the space picture or initial, else an icon. */
export function WorkspaceMark({ entry }: { entry: SpaceEntry }) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const name = useEntryName(entry);
  const room = entry.kind === 'space' ? mx.getRoom(entry.spaceId) : null;
  const src = room ? getRoomAvatarUrl(mx, room, 96, authenticated) : undefined;
  let mark: React.ReactNode = nameInitials(name).slice(0, 1);
  if (src) mark = <img className={css.workspaceMarkImage} src={src} alt="" />;
  else if (entry.kind !== 'space') {
    mark = <Icon src={entry.kind === 'direct' ? Icons.User : Icons.Hash} size="200" />;
  }
  return (
    // The workspace navigation's theme: mint on petrol in light and dark alike.
    <span className={classNames(workspaceNavTheme, css.workspaceMark)} aria-hidden>
      {mark}
    </span>
  );
}
