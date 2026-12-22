import React, { useId, useState } from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useIgnoredUsers } from '../../hooks/useIgnoredUsers';
import { haptic } from '../../plugins/android/ui';
import { getMemberAvatarMxc } from '../../utils/room';
import { mxcUrlToHttp } from '../../utils/matrix';
import { acceptInvite, InviteData, InviteTrust } from '../../pages/client/inbox/inviteData';
import { inviteFailureKey } from './data';
import { RowContent } from './ActivityRow';
import type { ActivityInvite, InviteOutcome } from './useActivity';
import * as css from './activity.css';

const NOTE_KEYS: Record<Exclude<InviteTrust, 'known'>, string> = {
  unknown: 'Phone.activity.invite_stranger',
  spam: 'Phone.activity.invite_spam',
};

/** The invite data says "Unknown" when the invite event names no sender. */
const UNKNOWN_SENDER = 'Unknown';

export const hasKnownSender = (invite: InviteData): boolean => invite.senderId !== UNKNOWN_SENDER;

/** The inviter as the row names them: their name, or "Someone" in the device language. */
export const useInviterName = (): ((invite: InviteData) => string) => {
  const { t } = useTranslation();
  return (invite) => (hasKnownSender(invite) ? invite.senderName : t('Phone.activity.someone'));
};

const contextKey = (invite: InviteData): string => {
  if (invite.isDirect) return 'Pages.activity.context_invite_direct';
  return invite.isSpace
    ? 'Pages.activity.context_invite_space'
    : 'Pages.activity.context_invite_room';
};

type Asking = 'decline' | 'ignore';
type Busy = 'accept' | Asking;

const ASK_COPY: Record<Asking, { title: string; text: string; button: string; busy: string }> = {
  decline: {
    title: 'Phone.activity.decline_title',
    text: 'Phone.activity.decline_text',
    button: 'Phone.activity.decline',
    busy: 'Phone.activity.declining',
  },
  ignore: {
    title: 'Phone.activity.ignore_title',
    text: 'Phone.activity.ignore_text',
    button: 'Phone.activity.ignore',
    busy: 'Phone.activity.ignoring',
  },
};

type InviteAnswerProps = {
  entry: ActivityInvite;
  onSettled: (entry: ActivityInvite, outcome: InviteOutcome) => void;
};

/**
 * The answer to an invite, given where it is: Accept joins at once; Decline, and "Ignore
 * sender" for likely spam, ask once in the same place, since they need a new invite to undo.
 */
export function InviteAnswer({ entry, onSettled }: InviteAnswerProps) {
  const { invite, trust } = entry;
  const mx = useMatrixClient();
  const { t } = useTranslation();
  const ignoredUsers = useIgnoredUsers();
  const inviterName = useInviterName();
  const askId = useId();
  const [asking, setAsking] = useState<Asking>();
  const [busy, setBusy] = useState<Busy>();
  const [error, setError] = useState<string>();

  const run = async (action: Busy, work: () => Promise<void>, failure: (e: unknown) => string) => {
    if (busy) return;
    setBusy(action);
    setError(undefined);
    try {
      await work();
      onSettled(entry, action === 'accept' ? 'accepted' : 'declined');
    } catch (problem) {
      setError(failure(problem));
      setBusy(undefined);
    }
  };

  const accept = () => {
    haptic('tick');
    run(
      'accept',
      () =>
        // Joined, but the direct chats list was not saved: the chat still works, so say nothing.
        acceptInvite(mx, invite.room, () => {
          // eslint-disable-next-line no-console
          console.warn('Joined, but the direct chats list was not updated.');
        }),
      (problem) => t(inviteFailureKey(problem, 'accept'))
    );
  };

  const confirm = (action: Asking) =>
    run(
      action,
      async () => {
        if (action === 'ignore' && !ignoredUsers.includes(invite.senderId)) {
          await mx.setIgnoredUsers([...ignoredUsers, invite.senderId]);
        }
        await mx.leave(invite.roomId);
      },
      (problem) =>
        action === 'ignore'
          ? t('Phone.activity.error_ignore')
          : t(inviteFailureKey(problem, 'decline'))
    );

  const copy = asking && ASK_COPY[asking];
  return (
    <>
      {error && (
        <span role="alert" className={css.error}>
          {error}
        </span>
      )}
      {copy && asking ? (
        <div role="group" aria-labelledby={askId} className={css.ask}>
          <strong id={askId} className={css.askTitle}>
            {t(copy.title, { name: asking === 'ignore' ? inviterName(invite) : invite.roomName })}
          </strong>
          <span className={css.note}>{t(copy.text)}</span>
          <div className={css.actions}>
            <button
              type="button"
              // The question took the place of the button that had the focus.
              ref={(button) => button?.focus({ preventScroll: true })}
              className={css.quietButton}
              aria-disabled={!!busy}
              onClick={() => !busy && setAsking(undefined)}
            >
              {t('Phone.common.cancel')}
            </button>
            <button
              type="button"
              className={css.criticalButton}
              aria-disabled={!!busy}
              onClick={() => confirm(asking)}
            >
              {busy ? t(copy.busy) : t(copy.button)}
            </button>
          </div>
        </div>
      ) : (
        <div className={css.actions}>
          <button type="button" className={css.mainButton} aria-disabled={!!busy} onClick={accept}>
            {busy === 'accept' ? t('Phone.activity.joining') : t('Phone.activity.accept')}
          </button>
          <button
            type="button"
            className={css.quietButton}
            aria-disabled={!!busy}
            onClick={() => !busy && setAsking('decline')}
          >
            {t('Phone.activity.decline')}
          </button>
          {trust === 'spam' && hasKnownSender(invite) && (
            <button
              type="button"
              className={css.quietButton}
              aria-disabled={!!busy}
              onClick={() => !busy && setAsking('ignore')}
            >
              {t('Phone.activity.ignore_sender')}
            </button>
          )}
        </div>
      )}
    </>
  );
}

type InviteRowProps = InviteAnswerProps & {
  now: number;
  selected?: boolean;
  /** Desktop: reads the invite beside the list. Phones answer in the row. */
  onSelect?: (roomId: string) => void;
  /** Opens a room just joined. */
  onOpenJoined: (invite: InviteData) => void;
};

/**
 * An invite: who asks, the room (or space, or person) and what it is about, a note for
 * strangers and likely spam, and the answer. Once answered, the row says so before it leaves.
 */
export function InviteRow({
  entry,
  now,
  selected,
  onSelect,
  onSettled,
  onOpenJoined,
}: InviteRowProps) {
  const { invite, trust, outcome } = entry;
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const { t } = useTranslation();
  const name = useInviterName()(invite);
  const titleId = useId();
  const avatarMxc = getMemberAvatarMxc(invite.room, invite.senderId);

  const content = (
    <RowContent
      avatar={{
        userId: invite.senderId,
        src: avatarMxc
          ? mxcUrlToHttp(mx, avatarMxc, authenticated, 96, 96, 'crop') ?? undefined
          : undefined,
      }}
      contextIcon={Icons.Mail}
      context={t(contextKey(invite))}
      ts={invite.inviteTs}
      now={now}
      person={name}
      text={
        invite.isDirect ? (
          <span id={titleId}>{t('Phone.activity.invited_direct')}</span>
        ) : (
          <>
            <strong id={titleId} className={css.roomName}>
              {invite.roomName}
            </strong>
            {invite.roomTopic && ` · ${invite.roomTopic}`}
          </>
        )
      }
      unread={!outcome}
      attention={trust !== 'spam'}
    />
  );

  return (
    <article className={css.row} aria-labelledby={titleId}>
      {onSelect ? (
        <button
          type="button"
          className={css.rowMain}
          data-activity-row
          aria-current={selected || undefined}
          onClick={() => (outcome === 'accepted' ? onOpenJoined(invite) : onSelect(invite.roomId))}
        >
          {content}
        </button>
      ) : (
        <div className={css.rowMain}>{content}</div>
      )}
      <div className={css.answer}>
        {trust !== 'known' && !outcome && (
          <span className={css.note}>
            <span className={css.noteIcon} aria-hidden>
              <Icon src={Icons.ShieldAlert} size="100" />
            </span>
            {t(NOTE_KEYS[trust], { name })}
          </span>
        )}
        {outcome ? (
          <div role="status" className={css.outcome}>
            {outcome === 'accepted' && <Icon src={Icons.Check} size="100" />}
            <span className={css.outcomeText}>
              {outcome === 'accepted'
                ? t('Phone.activity.joined', { name: invite.roomName })
                : t('Pages.activity.declined')}
            </span>
            {outcome === 'accepted' && (
              <button
                type="button"
                className={css.quietButton}
                onClick={() => onOpenJoined(invite)}
              >
                {t('Phone.activity.open')}
              </button>
            )}
          </div>
        ) : (
          <InviteAnswer entry={entry} onSettled={onSettled} />
        )}
      </div>
    </article>
  );
}
