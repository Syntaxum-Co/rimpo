import React, { useCallback, useState } from 'react';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { useJoinMode } from '../../../../hooks/useJoinMode';
import { joinOrAsk } from '../../../../utils/joinOrAsk';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useAlive } from '../../../../hooks/useAlive';
import { useJoinedRoomId } from '../../../../hooks/useJoinedRoomId';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { allRoomsAtom } from '../../../../state/room-list/roomList';
import { RoomSummaryLoader } from '../../../../components/RoomSummaryLoader';
import { RoomAvatar, TintedInitials } from '../../../../components/room-avatar';
import { RoomType } from '../../../../../types/matrix/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../../utils/matrix';
import type { JoinBeforeNavigateProps } from '../../../../features/join-before-navigate';
import { FormScreen } from '../chrome';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { usePhoneBack } from '../hooks/usePhoneBack';
import { failureKey } from '../data/native';
import * as css from './create.css';

type JoinActionProps = {
  roomId?: string;
  joinRule?: string;
  asked: boolean;
  busy: boolean;
  label: string;
  onClick: () => void;
};

/** The preview's one action, or word that the request to join was sent. */
function JoinAction({ roomId, joinRule, asked, busy, label, onClick }: JoinActionProps) {
  const { t } = useTranslation();
  const mode = useJoinMode(roomId, joinRule);
  const waiting = mode === 'asked';
  if (asked || waiting) {
    return (
      <p role="status" className={css.previewMeta}>
        {t('Pages.lobby.asked')}
      </p>
    );
  }
  return (
    <button
      type="button"
      className={css.primaryAction}
      aria-disabled={busy || undefined}
      onClick={onClick}
    >
      {mode === 'ask' ? t('Pages.lobby.ask') : label}
    </button>
  );
}

/**
 * A room or space the account has not joined, opened by address, link or lobby: its face from
 * the server's summary and one action, Cinny's join. Once joined it opens in this screen's place.
 */
export function JoinPreview({ roomIdOrAlias, eventId, viaServers }: JoinBeforeNavigateProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const authenticated = useMediaAuthentication();
  const back = usePhoneBack();
  const allRooms = useAtomValue(allRoomsAtom);
  const joinedId = useJoinedRoomId(allRooms, roomIdOrAlias);
  const { navigateRoom, navigateSpace } = useRoomNavigate();
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState<string>();

  const open = useCallback(
    (roomId: string) => {
      if (mx.getRoom(roomId)?.isSpaceRoom()) navigateSpace(roomId, { replace: true });
      else navigateRoom(roomId, eventId, { replace: true });
    },
    [mx, navigateRoom, navigateSpace, eventId]
  );

  const join = (joinRule?: string) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    joinOrAsk(mx, roomIdOrAlias, { viaServers, joinRule }).then(
      (room) => {
        if (!alive()) return;
        if (room === 'asked') setAsked(true);
        else open(room.roomId);
      },
      (failure) => {
        if (!alive()) return;
        setBusy(false);
        setError(t(failureKey(failure)));
      }
    );
  };

  return (
    <RoomSummaryLoader roomIdOrAlias={roomIdOrAlias}>
      {(summary) => {
        const name =
          (joinedId && mx.getRoom(joinedId)?.name) ||
          summary?.name ||
          getMxIdLocalPart(roomIdOrAlias) ||
          roomIdOrAlias;
        const space = summary?.room_type === RoomType.Space;
        const avatar = summary?.avatar_url
          ? mxcUrlToHttp(mx, summary.avatar_url, authenticated, 192, 192, 'crop') ?? undefined
          : undefined;
        const members = summary?.num_joined_members;
        let action = space ? t('Phone.join.join_space') : t('Phone.join.join_room');
        if (busy) action = t('Phone.join.joining');
        if (joinedId) action = t('Phone.join.open');
        return (
          <FormScreen title={name} onBack={back}>
            <div className={css.preview}>
              <PhoneAvatar size={64} shape="square">
                <RoomAvatar
                  roomId={roomIdOrAlias}
                  src={avatar}
                  alt={name}
                  renderFallback={() => <TintedInitials id={roomIdOrAlias} name={name} />}
                />
              </PhoneAvatar>
              <h2 className={css.previewName}>{name}</h2>
              <span className={css.previewMeta}>
                {[
                  space ? t('Phone.spaces.space') : undefined,
                  typeof members === 'number'
                    ? t('Phone.room.members', { count: members })
                    : undefined,
                  roomIdOrAlias,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {summary?.topic && <p className={css.previewTopic}>{summary.topic}</p>}
            </div>
            <div className={css.actions}>
              {error && (
                <p role="alert" className={css.failure}>
                  {error}
                </p>
              )}
              <JoinAction
                roomId={summary?.room_id}
                joinRule={joinedId || busy ? undefined : summary?.join_rule}
                asked={asked && !joinedId}
                busy={busy}
                label={action}
                onClick={joinedId ? () => open(joinedId) : () => join(summary?.join_rule)}
              />
            </div>
          </FormScreen>
        );
      }}
    </RoomSummaryLoader>
  );
}
