import React, { useId, useState } from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { RoomAvatar } from '../../../../components/room-avatar';
import { haptic } from '../../../../plugins/android/ui';
import { acceptInvite, InviteData, InviteTrust } from '../../inbox/inviteData';
import { inviteFailureKey } from '../data/activity';
import { formatConversationTime } from '../data/conversations';
import { PhoneAvatar, TintedInitials } from '../conversations/SpaceSwitcherSheet';
import * as listCss from '../conversations/conversations.css';
import * as css from './activity.css';

const NOTE_KEYS: Record<Exclude<InviteTrust, 'known'>, string> = {
  unknown: 'Phone.activity.invite_stranger',
  spam: 'Phone.activity.invite_spam',
};

type InviteRowProps = {
  invite: InviteData;
  trust: InviteTrust;
  now: number;
  /** Declining asks first: the parent opens its confirm sheet. */
  onDecline: (invite: InviteData) => void;
  onAccepted: (invite: InviteData) => void;
};

/**
 * An invite: the room (or person), who invited you and when, a note for strangers and likely
 * spam, then Decline and Accept. Accepting joins at once; the room leaves this list for Chats.
 */
export function InviteRow({ invite, trust, now, onDecline, onAccepted }: InviteRowProps) {
  const mx = useMatrixClient();
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string>();

  const accept = async () => {
    if (joining) return;
    haptic('tick');
    setJoining(true);
    setError(undefined);
    try {
      await acceptInvite(mx, invite.room);
      onAccepted(invite);
    } catch (failure) {
      setError(t(inviteFailureKey(failure, 'accept')));
      setJoining(false);
    }
  };

  let line = t('Phone.activity.invited_by', { name: invite.senderName });
  if (invite.isDirect) line = t('Phone.activity.invited_direct');
  else if (invite.isSpace) line = t('Phone.activity.invited_space', { name: invite.senderName });

  return (
    <article className={css.invite} aria-labelledby={titleId}>
      <PhoneAvatar size={48} shape={invite.isDirect ? 'circle' : 'square'}>
        <RoomAvatar
          roomId={invite.roomId}
          src={invite.roomAvatar}
          renderFallback={() => <TintedInitials id={invite.roomId} name={invite.roomName} />}
        />
      </PhoneAvatar>
      <div className={css.inviteBody}>
        <span className={listCss.rowLine}>
          <span id={titleId} className={listCss.rowName}>
            {invite.roomName}
          </span>
          {invite.inviteTs !== undefined && (
            <time className={listCss.rowTime} dateTime={new Date(invite.inviteTs).toISOString()}>
              {formatConversationTime(
                invite.inviteTs,
                now,
                i18n.language,
                t('Phone.conversations.yesterday')
              )}
            </time>
          )}
        </span>
        <span className={css.inviteLine}>{line}</span>
        {trust !== 'known' && (
          <span className={css.inviteNote}>
            <span className={css.inviteNoteIcon}>
              <Icon src={Icons.ShieldAlert} size="100" />
            </span>
            {t(NOTE_KEYS[trust], { name: invite.senderName })}
          </span>
        )}
        <div className={css.inviteActions}>
          <button
            type="button"
            className={css.declineButton}
            aria-disabled={joining}
            onClick={() => !joining && onDecline(invite)}
          >
            {t('Phone.activity.decline')}
          </button>
          <button
            type="button"
            className={css.acceptButton}
            aria-disabled={joining}
            onClick={accept}
          >
            {joining ? t('Phone.activity.joining') : t('Phone.activity.accept')}
          </button>
        </div>
        {error && (
          <span role="alert" className={css.error}>
            {error}
          </span>
        )}
      </div>
    </article>
  );
}
