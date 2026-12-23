import React, { useEffect, useState } from 'react';
import { Room } from 'matrix-js-sdk';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useAlive } from '../../../../hooks/useAlive';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { usePowerLevels } from '../../../../hooks/usePowerLevels';
import { useRoomCreators } from '../../../../hooks/useRoomCreators';
import { useIsNotes } from '../../../../features/notes/useNotes';
import { useRoomPermissions } from '../../../../hooks/useRoomPermissions';
import { useMemberPowerCompare } from '../../../../hooks/useMemberPowerCompare';
import { useMembership } from '../../../../hooks/useMembership';
import { StatusLine } from '../../../../features/status/PersonStatus';
import { Presence, useUserPresence } from '../../../../hooks/useUserPresence';
import { useAllJoinedRoomsSet, useGetRoom } from '../../../../hooks/useGetRoom';
import {
  useCloseUserRoomProfile,
  useUserRoomProfileState,
} from '../../../../state/hooks/userRoomProfile';
import { Membership } from '../../../../../types/matrix/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../../utils/matrix';
import { getMemberAvatarMxc, getMemberDisplayName } from '../../../../utils/room';
import { nameInitials } from '../../../../utils/common';
import { copyToClipboard } from '../../../../utils/dom';
import { UserAvatar } from '../../../../components/user-avatar';
import { OffboardRow } from '../../../../features/offboarding/OffboardRow';
import { getDirectCreatePath, withSearchParam } from '../../../pathUtils';
import { DirectCreateSearchParams } from '../../../paths';
import { afterLayersClose, BottomSheet, TextField } from '../chrome';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { ActionRow } from '../conversations/RoomActionsSheet';
import { failureKey } from '../data/native';
import * as formCss from '../chrome/forms.css';
import {
  RoleChange,
  RoleChangeSheet,
  RolePickerSheet,
  useGiveRole,
  useMemberRole,
} from '../roles/MemberRole';
import { sheetActionButton } from '../chrome/chrome.css';
import * as css from './profile.css';

type Moderation = 'kick' | 'ban' | 'unban' | 'invite';

const CONFIRM: Record<Moderation, { title: string; text: string; action: string }> = {
  kick: {
    title: 'Phone.profile.kick_title',
    text: 'Phone.profile.kick_text',
    action: 'Phone.profile.kick',
  },
  ban: {
    title: 'Phone.profile.ban_title',
    text: 'Phone.profile.ban_text',
    action: 'Phone.profile.ban',
  },
  unban: {
    title: 'Phone.profile.unban_title',
    text: 'Phone.profile.unban_text',
    action: 'Phone.profile.unban',
  },
  invite: {
    title: 'Phone.profile.invite_title',
    text: 'Phone.profile.invite_text',
    action: 'Phone.profile.invite',
  },
};

const COPIED_MS = 2000;
// A ban reason is a short note shown to the person and the room's moderators.
const MAX_REASON = 300;

/** The sheet's rows for one person in one room: Cinny's profile actions and moderation. */
function ProfileBody({
  room,
  userId,
  onMessage,
  onRole,
  onClose,
}: {
  room: Room;
  userId: string;
  onMessage: () => void;
  onRole: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const powerLevels = usePowerLevels(room);
  const creators = useRoomCreators(room);
  const notes = useIsNotes(room.roomId);
  const permissions = useRoomPermissions(creators, powerLevels);
  const { hasMorePower } = useMemberPowerCompare(creators, powerLevels);
  const membership = useMembership(room, userId);
  const presence = useUserPresence(userId);
  const [confirm, setConfirm] = useState<Moderation>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [banReason, setBanReason] = useState('');
  const alive = useAlive();

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const myUserId = mx.getSafeUserId();
  const me = userId === myUserId;
  const outranks = hasMorePower(myUserId, userId);
  const canKick = permissions.action('kick', myUserId) && outranks;
  const canBan = permissions.action('ban', myUserId) && outranks;
  const canUnban = permissions.action('ban', myUserId);
  const canInvite = !notes && permissions.action('invite', myUserId);
  const role = useMemberRole(room, userId);
  const inRoom = membership === Membership.Join || membership === Membership.Invite;
  const avatarMxc = getMemberAvatarMxc(room, userId);
  const avatar = avatarMxc
    ? mxcUrlToHttp(mx, avatarMxc, authenticated, 192, 192, 'crop') ?? undefined
    : undefined;
  const name = getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId;
  const member = room.getMember(userId);
  const reason = member?.events.member?.getContent().reason;

  const moderate = (action: Moderation) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const calls: Record<Moderation, () => Promise<unknown>> = {
      kick: () => mx.kick(room.roomId, userId),
      ban: () => mx.ban(room.roomId, userId, banReason.trim() || undefined),
      unban: () => mx.unban(room.roomId, userId),
      invite: () => mx.invite(room.roomId, userId),
    };
    calls[action]().then(
      () => {
        if (!alive()) return;
        setBusy(false);
        setConfirm(undefined);
        onClose();
      },
      (failure) => {
        if (!alive()) return;
        setBusy(false);
        setError(t(failureKey(failure)));
      }
    );
  };

  if (confirm) {
    const copy = CONFIRM[confirm];
    return (
      <div className={formCss.confirm}>
        <strong>{t(copy.title, { name })}</strong>
        <span>{t(copy.text, { name, room: room.name })}</span>
        {confirm === 'ban' && (
          <TextField
            label={t('Phone.profile.ban_reason')}
            helper={t('Phone.profile.ban_reason_helper')}
            value={banReason}
            maxLength={MAX_REASON}
            onChange={setBanReason}
          />
        )}
        {error && (
          <span role="alert" className={formCss.critical}>
            {error}
          </span>
        )}
        <div className={formCss.confirmActions}>
          <button
            type="button"
            className={sheetActionButton}
            onClick={() => {
              if (busy) return;
              setConfirm(undefined);
              setBanReason('');
            }}
          >
            {t('Phone.common.cancel')}
          </button>
          <button
            type="button"
            className={
              confirm === 'kick' || confirm === 'ban' ? formCss.criticalButton : sheetActionButton
            }
            aria-disabled={busy || undefined}
            onClick={() => moderate(confirm)}
          >
            {t(copy.action)}
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className={css.head}>
        <PhoneAvatar size={64} shape="circle">
          <UserAvatar userId={userId} src={avatar} renderFallback={() => nameInitials(name)} />
        </PhoneAvatar>
        <div className={css.headText}>
          <span className={css.userId}>{userId}</span>
          {!notes && inRoom && !role.canChange && <span className={css.userId}>{role.name}</span>}
          {presence?.presence === Presence.Online && (
            <span className={css.status}>{t('Phone.room.online')}</span>
          )}
          <StatusLine userId={userId} />
        </div>
      </div>
      {membership === Membership.Ban && (
        <p className={css.note}>
          {reason ? t('Phone.profile.banned_reason', { reason }) : t('Phone.profile.banned')}
        </p>
      )}
      {membership === Membership.Invite && <p className={css.note}>{t('Phone.profile.invited')}</p>}
      {!me && (
        <ActionRow icon={Icons.Message} label={t('Phone.profile.message')} onClick={onMessage} />
      )}
      <ActionRow
        icon={copied ? Icons.Check : Icons.Copy}
        label={copied ? t('Phone.profile.copied') : t('Phone.profile.copy_id')}
        onClick={() => {
          copyToClipboard(userId);
          setCopied(true);
        }}
      />
      {!notes && inRoom && role.canChange && (
        <ActionRow
          icon={Icons.ShieldUser}
          label={t('Phone.roles.role_now', { role: role.name })}
          onClick={onRole}
        />
      )}
      {!me && canInvite && membership === Membership.Leave && (
        <ActionRow
          icon={Icons.UserPlus}
          label={t('Phone.profile.invite')}
          onClick={() => setConfirm('invite')}
        />
      )}
      {!me && canKick && (membership === Membership.Join || membership === Membership.Invite) && (
        <ActionRow
          icon={Icons.ArrowGoRightCross}
          label={
            membership === Membership.Invite ? t('Phone.profile.uninvite') : t('Phone.profile.kick')
          }
          critical
          onClick={() => setConfirm('kick')}
        />
      )}
      {!me && canBan && membership !== Membership.Ban && (
        <ActionRow
          icon={Icons.Prohibited}
          label={t('Phone.profile.ban')}
          critical
          onClick={() => setConfirm('ban')}
        />
      )}
      {!me && canUnban && membership === Membership.Ban && (
        <ActionRow
          icon={Icons.Prohibited}
          label={t('Phone.profile.unban')}
          onClick={() => setConfirm('unban')}
        />
      )}
      <OffboardRow room={room} userId={userId} />
    </>
  );
}

/** Changing the role of the person whose profile was open. */
function ProfileRole({
  room,
  userId,
  onClose,
}: {
  room: Room;
  userId?: string;
  onClose: () => void;
}) {
  const [change, setChange] = useState<RoleChange>();
  const [error, setError] = useState<string>();
  const { t } = useTranslation();
  const giveRole = useGiveRole(room, setChange, setError);
  return (
    <>
      <RolePickerSheet room={room} userId={userId} onSelect={giveRole} onClose={onClose} />
      <RoleChangeSheet room={room} change={change} onClose={() => setChange(undefined)} />
      <BottomSheet
        open={!!error}
        onClose={() => setError(undefined)}
        title={t('Phone.roles.failed')}
      >
        <p className={formCss.sectionNote}>{error}</p>
      </BottomSheet>
    </>
  );
}

/**
 * A person's profile in a room, as a bottom sheet instead of Cinny's popout: their picture
 * and ID, Message, Copy ID, and the moderation the account's power allows. Opened by anything
 * that calls Cinny's `useOpenUserRoomProfile` (a tap on an avatar, a mention, a member row).
 */
export function PhoneUserProfileRenderer() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const state = useUserRoomProfileState();
  const close = useCloseUserRoomProfile();
  const allJoinedRooms = useAllJoinedRoomsSet();
  const getRoom = useGetRoom(allJoinedRooms);
  const [roleFor, setRoleFor] = useState<string>();
  // Keeps the rows while the sheet slides out after the state is cleared.
  const [shown, setShown] = useState(state);
  useEffect(() => {
    if (state) setShown(state);
  }, [state]);

  // A profile asked for in a room the account is not in has nothing to show: clear it, so
  // the next request for the same person still opens.
  const joined = !!state && !!getRoom(state.roomId);
  useEffect(() => {
    if (state && !joined) close();
  }, [state, joined, close]);

  const current = state ?? shown;
  const room = current ? getRoom(current.roomId) : undefined;
  if (!current || !room) return null;
  const { userId } = current;
  const name = getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId;

  // The chat screen takes the sheet's history entry, so back from it returns to the room.
  const message = () => {
    close();
    const params: DirectCreateSearchParams = { userId };
    afterLayersClose(() =>
      navigate(withSearchParam(getDirectCreatePath(), params), { replace: true })
    );
  };

  // The role has its own sheet, once this one is gone.
  const changeRole = () => {
    close();
    afterLayersClose(() => setRoleFor(userId));
  };

  return (
    <>
      <BottomSheet open={joined} onClose={close} title={name} label={t('Phone.profile.title')}>
        <ProfileBody
          key={`${room.roomId}/${userId}`}
          room={room}
          userId={userId}
          onMessage={message}
          onRole={changeRole}
          onClose={close}
        />
      </BottomSheet>
      <ProfileRole room={room} userId={roleFor} onClose={() => setRoleFor(undefined)} />
    </>
  );
}
