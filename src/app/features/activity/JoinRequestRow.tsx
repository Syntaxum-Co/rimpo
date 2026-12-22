import React, { useId, useState } from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../icons';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { haptic } from '../../plugins/android/ui';
import { getMemberAvatarMxc, getMemberDisplayName } from '../../utils/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../utils/matrix';
import { RowContent } from './ActivityRow';
import type { ActivityRequest, RequestOutcome } from './useActivity';
import * as css from './activity.css';

type JoinRequestRowProps = {
  entry: ActivityRequest;
  now: number;
  onSettled: (entry: ActivityRequest, outcome: RequestOutcome) => void;
};

/** Someone asks to join a room of yours: who, why, and the answer, given in the row. */
export function JoinRequestRow({ entry, now, onSettled }: JoinRequestRowProps) {
  const { request, outcome } = entry;
  const { roomId, userId } = request;
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const titleId = useId();
  const [busy, setBusy] = useState<RequestOutcome>();
  const [failed, setFailed] = useState(false);
  const room = mx.getRoom(roomId);
  if (!room) return null;

  const name = getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId;
  const avatarMxc = getMemberAvatarMxc(room, userId);

  const answer = async (next: RequestOutcome) => {
    if (busy) return;
    haptic('tick');
    setBusy(next);
    setFailed(false);
    try {
      // An invite is how a request is accepted; removing the person is how it is declined.
      if (next === 'let_in') await mx.invite(roomId, userId);
      else await mx.kick(roomId, userId);
      onSettled(entry, next);
    } catch {
      setFailed(true);
      setBusy(undefined);
    }
  };

  return (
    <article className={css.row} aria-labelledby={titleId} data-join-request>
      <div className={css.rowMain}>
        <RowContent
          avatar={{
            userId,
            src: avatarMxc
              ? mxcUrlToHttp(mx, avatarMxc, authenticated, 96, 96, 'crop') ?? undefined
              : undefined,
          }}
          contextIcon={Icons.UserPlus}
          context={t('Pages.activity.context_request', { room: room.name })}
          ts={request.ts}
          now={now}
          person={name}
          text={
            <>
              <span id={titleId}>{t('Pages.activity.request_text')}</span>
              {request.reason && ` · “${request.reason}”`}
            </>
          }
          unread={!outcome}
          attention
        />
      </div>
      <div className={css.answer}>
        {failed && (
          <span role="alert" className={css.error}>
            {t('Pages.activity.request_failed')}
          </span>
        )}
        {outcome ? (
          <div role="status" className={css.outcome}>
            {outcome === 'let_in' && <Icon src={Icons.Check} size="100" />}
            <span className={css.outcomeText}>
              {outcome === 'let_in'
                ? t('Pages.activity.request_let_in', { name })
                : t('Pages.activity.request_declined')}
            </span>
          </div>
        ) : (
          <div className={css.actions}>
            <button
              type="button"
              className={css.mainButton}
              aria-disabled={!!busy}
              onClick={() => answer('let_in')}
            >
              {busy === 'let_in' ? t('Pages.activity.letting_in') : t('Pages.activity.let_in')}
            </button>
            <button
              type="button"
              className={css.quietButton}
              aria-disabled={!!busy}
              onClick={() => answer('declined')}
            >
              {busy === 'declined' ? t('Phone.activity.declining') : t('Phone.activity.decline')}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
