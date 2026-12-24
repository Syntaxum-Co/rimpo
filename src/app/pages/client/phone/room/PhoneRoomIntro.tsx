import React from 'react';
import { Room } from 'matrix-js-sdk';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { Icon } from 'folds';
import { Icons } from '../../../../icons';
import { IRoomCreateContent, Membership, StateEvent } from '../../../../../types/matrix/room';
import { getMemberDisplayName, getStateEvent } from '../../../../utils/room';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useRoomAvatar, useRoomName, useRoomTopic } from '../../../../hooks/useRoomMeta';
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../../utils/matrix';
import { mDirectAtom } from '../../../../state/mDirectList';
import { usePowerLevels } from '../../../../hooks/usePowerLevels';
import { useRoomCreators } from '../../../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../../../hooks/useRoomPermissions';
import { useIsNotes } from '../../../../features/notes/useNotes';
import { ConversationFace, PhoneAvatar } from '../chrome/PhoneAvatar';
import * as css from './room.css';

/**
 * The start of a room on phones: its avatar, name and topic, who created it and when, and an
 * "Invite people" button, for those allowed to invite, that opens the room's invite sheet.
 */
export function PhoneRoomIntro({ room, onInvite }: { room: Room; onInvite?: () => void }) {
  const { t, i18n } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const { navigateRoom } = useRoomNavigate();
  const direct = useAtomValue(mDirectAtom).has(room.roomId);
  const dmUserId = direct ? room.guessDMUserId() : undefined;
  const powerLevels = usePowerLevels(room);
  const creators = useRoomCreators(room);
  const permissions = useRoomPermissions(creators, powerLevels);
  // A direct chat is between two people; Room info still invites others.
  const canInvite = !direct && !!onInvite && permissions.action('invite', mx.getSafeUserId());
  const notes = useIsNotes(room.roomId);
  const name = useRoomName(room);
  const topic = useRoomTopic(room);
  const avatarMxc = useRoomAvatar(room, direct);
  const avatarSrc = avatarMxc
    ? mxcUrlToHttp(mx, avatarMxc, authenticated, 128, 128, 'crop') ?? undefined
    : undefined;

  const createEvent = getStateEvent(room, StateEvent.RoomCreate);
  const ts = createEvent?.getTs();
  const creatorId = createEvent?.getSender();
  const creator =
    creatorId && (getMemberDisplayName(room, creatorId) ?? getMxIdLocalPart(creatorId));
  const date =
    ts !== undefined
      ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(ts)
      : undefined;
  const prevRoomId = createEvent?.getContent<IRoomCreateContent>()?.predecessor?.room_id;
  const prevJoined =
    typeof prevRoomId === 'string' && mx.getRoom(prevRoomId)?.getMyMembership() === Membership.Join;

  if (notes) {
    return (
      <section className={css.intro} aria-label={t('SelfChat.title')} data-phone-intro>
        <PhoneAvatar size={64} shape="circle">
          <ConversationFace roomId={room.roomId} name={name} />
        </PhoneAvatar>
        <h2 className={css.introName}>{t('SelfChat.title')}</h2>
        <p className={css.introText}>{t('SelfChat.intro')}</p>
      </section>
    );
  }

  return (
    <section className={css.intro} aria-label={t('Phone.intro.label')} data-phone-intro>
      <PhoneAvatar size={64} shape={direct ? 'circle' : 'square'}>
        <ConversationFace roomId={room.roomId} name={name} src={avatarSrc} userId={dmUserId} />
      </PhoneAvatar>
      <h2 className={css.introName}>{name}</h2>
      <p className={css.introText}>
        {topic || (direct ? t('Room.intro.direct', { name }) : t('Room.intro.room', { name }))}
      </p>
      {!direct && creator && date && (
        <p className={css.introMeta}>{t('Phone.intro.created', { name: creator, date })}</p>
      )}
      {canInvite && (
        <button type="button" className={css.introButton} onClick={onInvite}>
          <Icon size="200" src={Icons.UserPlus} />
          {t('Phone.intro.invite')}
        </button>
      )}
      {prevJoined && (
        <button
          type="button"
          className={css.introLink}
          onClick={() => navigateRoom(prevRoomId, undefined)}
        >
          {t('Phone.intro.old_room')}
        </button>
      )}
    </section>
  );
}
