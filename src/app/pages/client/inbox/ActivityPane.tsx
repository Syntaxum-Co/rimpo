import React, { ReactNode } from 'react';
import { Icon, IconSrc } from 'folds';
import { useAtomValue } from 'jotai';
import { Room as MatrixRoom } from 'matrix-js-sdk';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { useSelectedRoom } from '../../../hooks/router/useSelectedRoom';
import { useInboxInvitesSelected } from '../../../hooks/router/useInbox';
import { useSearchParamsViaServers } from '../../../hooks/router/useSearchParamsViaServers';
import { IsDirectRoomProvider, RoomProvider } from '../../../hooks/useRoom';
import { mDirectAtom } from '../../../state/mDirectList';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { allInvitesAtom } from '../../../state/room-list/inviteList';
import { getMxIdServer } from '../../../utils/matrix';
import { JoinBeforeNavigate } from '../../../features/join-before-navigate';
import { InviteAnswer, useInviterName } from '../../../features/activity/InviteRow';
import * as css from '../../../features/activity/activity.css';
import { RoomAvatar } from '../../../components/room-avatar';
import { getInboxFilterPath } from '../../pathUtils';
import { PhoneAvatar, TintedInitials } from '../phone/chrome';
import { inviteTrust, makeInviteData } from './inviteData';

/** Nothing opened yet: one line where the conversation will be. */
export function ActivityStart() {
  const { t } = useTranslation();
  return (
    <div className={css.pane}>
      <p className={css.paneHint}>{t('Pages.activity.pane_hint')}</p>
    </div>
  );
}

function Fact({ icon, children }: { icon: IconSrc; children: ReactNode }) {
  return (
    <li className={css.fact}>
      <Icon src={icon} size="100" />
      <span>{children}</span>
    </li>
  );
}

/** What an invite asks you to join, with what is worth knowing before you answer. */
function InvitePane({ room }: { room: MatrixRoom }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const navigate = useNavigate();
  const authenticated = useMediaAuthentication();
  const allRooms = useAtomValue(allRoomsAtom);
  const inviterName = useInviterName();
  const onInvites = useInboxInvitesSelected();
  const invite = makeInviteData(mx, room, authenticated);
  const trust = inviteTrust(mx, allRooms, invite);
  const name = inviterName(invite);
  const server = getMxIdServer(invite.senderId);

  return (
    <div className={css.pane}>
      <div className={css.invitePane}>
        <div className={css.inviteHead}>
          <PhoneAvatar size={64} shape={invite.isDirect ? 'circle' : 'square'}>
            <RoomAvatar
              roomId={invite.roomId}
              src={invite.roomAvatar}
              renderFallback={() => <TintedInitials id={invite.roomId} name={invite.roomName} />}
            />
          </PhoneAvatar>
          <div>
            <h2 className={css.inviteTitle}>{invite.roomName}</h2>
            <p className={css.inviteBy}>
              {invite.isDirect
                ? t('Phone.activity.invited_direct')
                : t(invite.isSpace ? 'Phone.activity.invited_space' : 'Phone.activity.invited_by', {
                    name,
                  })}
            </p>
          </div>
        </div>
        {invite.roomTopic && <p className={css.inviteTopic}>{invite.roomTopic}</p>}
        {invite.reason && <p className={css.inviteTopic}>“{invite.reason}”</p>}
        <ul className={css.facts}>
          {trust !== 'known' && (
            <Fact icon={Icons.ShieldAlert}>
              {t(
                trust === 'spam' ? 'Phone.activity.invite_spam' : 'Phone.activity.invite_stranger',
                {
                  name,
                }
              )}
            </Fact>
          )}
          {server && server !== mx.getDomain() && (
            <Fact icon={Icons.Server}>{t('Pages.activity.fact_server', { name, server })}</Fact>
          )}
          {invite.isEncrypted && (
            <Fact icon={Icons.Lock}>{t('Pages.activity.fact_encrypted')}</Fact>
          )}
        </ul>
        <InviteAnswer
          entry={{ invite, trust }}
          onSettled={(_, outcome) => {
            // A room joined here opens in this same place; the list drops the invite.
            if (outcome === 'declined') {
              navigate(getInboxFilterPath(onInvites ? 'invites' : 'all'), { replace: true });
            }
          }}
        />
      </div>
    </div>
  );
}

/** The conversation of the selected item, beside the list; or the invite, until it is answered. */
export function ActivityPane({ children }: { children: ReactNode }) {
  const mx = useMatrixClient();
  const { roomIdOrAlias, eventId } = useParams();
  const viaServers = useSearchParamsViaServers();
  const room = mx.getRoom(useSelectedRoom());
  const joined = useAtomValue(allRoomsAtom);
  const invites = useAtomValue(allInvitesAtom);
  const directs = useAtomValue(mDirectAtom);

  if (room && invites.includes(room.roomId)) return <InvitePane key={room.roomId} room={room} />;
  if (!room || !joined.includes(room.roomId)) {
    return (
      <JoinBeforeNavigate
        roomIdOrAlias={roomIdOrAlias ?? ''}
        eventId={eventId}
        viaServers={viaServers}
      />
    );
  }
  return (
    <RoomProvider key={room.roomId} value={room}>
      <IsDirectRoomProvider value={directs.has(room.roomId)}>
        <div key={eventId} className={css.pane}>
          {children}
        </div>
      </IsDirectRoomProvider>
    </RoomProvider>
  );
}
