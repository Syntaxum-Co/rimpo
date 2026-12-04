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

/** Main's invite data says "Unknown" when the invite event names no sender. */
const UNKNOWN_SENDER = 'Unknown';

export const hasKnownSender = (invite: InviteData): boolean => invite.senderId !== UNKNOWN_SENDER;

/** The inviter as the row names them: their name, or "Someone" in the device language. */
export const useInviterName = (): ((invite: InviteData) => string) => {
  const { t } = useTranslation();
  return (invite) => (hasKnownSender(invite) ? invite.senderName : t('Phone.activity.someone'));
};

export type InviteAction = 'decline' | 'ignore';

type InviteRowProps = {
  invite: InviteData;
  trust: InviteTrust;
  now: number;
  /** Declining and ignoring ask first: the parent opens its confirm sheet. */
  onConfirm: (invite: InviteData, action: InviteAction) => void;
  onAccepted: (invite: InviteData) => void;
};

/**
 * An invite: the room (or person), who invited you and when, a note for strangers and likely
 * spam, then Decline and Accept (and "Ignore sender" for likely spam). Accepting joins at
 * once; the room leaves this list for Chats.
 */
export function InviteRow({ invite, trust, now, onConfirm, onAccepted }: InviteRowProps) {
  const mx = useMatrixClient();
  const { t, i18n } = useTranslation();
  const inviterName = useInviterName();
  const titleId = useId();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string>();
  const name = inviterName(invite);

  const accept = async () => {
    if (joining) return;
    haptic('tick');
    setJoining(true);
    setError(undefined);
    try {
      // Joined, but the direct chats list was not saved: the chat still works, so say nothing.
      await acceptInvite(mx, invite.room, () => {
        // eslint-disable-next-line no-console
        console.warn('Joined, but the direct chats list was not updated.');
      });
      onAccepted(invite);
    } catch (failure) {
      setError(t(inviteFailureKey(failure, 'accept')));
      setJoining(false);
    }
  };

  let line = t('Phone.activity.invited_by', { name });
  if (invite.isDirect) line = t('Phone.activity.invited_direct');
  else if (invite.isSpace) line = t('Phone.activity.invited_space', { name });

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
            {t(NOTE_KEYS[trust], { name })}
          </span>
        )}
        <div className={css.inviteActions}>
          {trust === 'spam' && hasKnownSender(invite) && (
            <button
              type="button"
              className={css.declineButton}
              aria-disabled={joining}
              onClick={() => !joining && onConfirm(invite, 'ignore')}
            >
              {t('Phone.activity.ignore_sender')}
            </button>
          )}
          <button
            type="button"
            className={css.declineButton}
            aria-disabled={joining}
            onClick={() => !joining && onConfirm(invite, 'decline')}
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
