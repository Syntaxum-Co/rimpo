import React, { useState } from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { workspaceNavTheme } from '../../../../../colors.css';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useAuthenticatedMediaUrl } from '../../../../hooks/useAuthenticatedMediaUrl';
import { useUserProfile } from '../../../../hooks/useUserProfile';
import { mxcUrlToHttp } from '../../../../utils/matrix';
import { getRoomAvatarUrl } from '../../../../utils/room';
import { nameInitials } from '../../../../utils/common';
import { UserAvatar } from '../../../../components/user-avatar';
import { usePendingApprovals } from '../../../../features/agents/approvals/usePendingApprovals';
import { getAgentsPath, getSettingsPath } from '../../../pathUtils';
import { TopAppBarAction, useRipple } from '../chrome';
import { rippleHost } from '../chrome/chrome.css';
import { phoneLocation, PhoneTabState } from '../tabs';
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
      className={classNames(css.ownAvatarButton, rippleHost)}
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

/**
 * The tab-root header's Agents button: Agents is pushed over the tab that opened it, so back
 * returns there.
 */
export function AgentsShortcut() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const waiting = usePendingApprovals()?.length ?? 0;
  const open = () => {
    const state: PhoneTabState = { phoneOpenedFrom: phoneLocation(pathname).tab };
    navigate(getAgentsPath(), { state });
  };
  return (
    <TopAppBarAction
      icon={Icons.Bot}
      label={
        waiting > 0
          ? `${t('Phone.agents.open')}, ${t('Pages.approvals.waiting', { count: waiting })}`
          : t('Phone.agents.open')
      }
      dot={waiting > 0}
      onClick={open}
    />
  );
}

/** The right side of every tab-root header: Agents, then the account. */
export function TabHeaderActions() {
  return (
    <>
      <AgentsShortcut />
      <OwnAvatar />
    </>
  );
}

/**
 * The current entry's 36 dp petrol tile: the space picture or initial, else an icon. The
 * initial stays while the picture loads and when it fails.
 */
export function WorkspaceMark({ entry }: { entry: SpaceEntry }) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const name = useEntryName(entry);
  const room = entry.kind === 'space' ? mx.getRoom(entry.spaceId) : null;
  const src = useAuthenticatedMediaUrl(
    room ? getRoomAvatarUrl(mx, room, 96, authenticated) : undefined
  );
  const [failed, setFailed] = useState<string>();
  let mark: React.ReactNode = nameInitials(name).slice(0, 1);
  if (src && failed !== src) {
    mark = (
      <img
        className={css.workspaceMarkImage}
        src={src}
        alt=""
        draggable={false}
        onError={() => setFailed(src)}
      />
    );
  } else if (entry.kind !== 'space') {
    mark = <Icon src={Icons.Hash} size="200" />;
  }
  return (
    // The workspace navigation's theme: mint on petrol in light and dark alike.
    <span
      className={classNames(workspaceNavTheme, css.workspaceMark)}
      data-workspace-mark
      aria-hidden
    >
      {mark}
    </span>
  );
}
