import React from 'react';
import classNames from 'classnames';
import { Icon } from 'folds';
import { useAtomValue, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import type { Room } from 'matrix-js-sdk';
import { StateEvent } from '../../../types/matrix/room';
import { Icons } from '../../icons';
import { useCallMembers, useCallSession } from '../../hooks/useCall';
import { useCallEmbed, useCallStart } from '../../hooks/useCallEmbed';
import { useLivekitSupport } from '../../hooks/useLivekitSupport';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { getPowersLevelFromMatrixEvent } from '../../hooks/usePowerLevels';
import { getRoomCreatorsForRoomId } from '../../hooks/useRoomCreators';
import { getRoomPermissionsAPI } from '../../hooks/useRoomPermissions';
import { useRoomNavigate } from '../../hooks/useRoomNavigate';
import { phoneCallOpenAtom } from '../../state/callEmbed';
import { mDirectAtom } from '../../state/mDirectList';
import { getStateEvent } from '../../utils/room';
import { webRTCSupported } from '../../utils/rtc';
import { PersonFace } from '../tasks/TaskForm';
import { ownerName } from '../tasks/taskWords';
import type { TimedItem } from './dayPlan';
import { meetingLink, useOpenConversation } from './useOpenEvent';
import * as css from './Day.css';

const MAX_FACES = 4;

/** The call going on in the room of what comes next: who is in it, and the way in. */
function RoomCall({ room }: { room: Room }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const members = useCallMembers(useCallSession(room));
  const livekit = useLivekitSupport();
  const embed = useCallEmbed();
  const direct = useAtomValue(mDirectAtom).has(room.roomId);
  const start = useCallStart(direct);
  const setOpen = useSetAtom(phoneCallOpenAtom);
  const { navigateRoom } = useRoomNavigate();
  const people = [...new Set(members.map(({ sender }) => sender))].filter(
    (userId): userId is string => !!userId
  );
  if (people.length === 0) return null;

  const levels = getPowersLevelFromMatrixEvent(getStateEvent(room, StateEvent.RoomPowerLevels));
  const permissions = getRoomPermissionsAPI(getRoomCreatorsForRoomId(mx, room.roomId), levels);
  const allowed = permissions.stateEvent(StateEvent.GroupCallMemberPrefix, mx.getSafeUserId());
  const join = () => {
    navigateRoom(room.roomId);
    if (!embed) start(room, { microphone: true, video: false, sound: true });
    setOpen(true);
  };
  const canJoin =
    allowed && livekit && webRTCSupported() && (!embed || embed.roomId === room.roomId);
  return (
    <>
      <span
        className={css.Faces}
        role="img"
        aria-label={people.map((userId) => ownerName(room, userId)).join(', ')}
      >
        {people.slice(0, MAX_FACES).map((userId) => (
          <span key={userId} className={css.Face}>
            <PersonFace room={room} person={{ userId, name: ownerName(room, userId) }} />
          </span>
        ))}
      </span>
      {canJoin && (
        <button type="button" className={classNames(css.Button, css.ButtonMain)} onClick={join}>
          <Icon size="200" src={Icons.VideoCamera} />
          {t('Day.join')}
        </button>
      )}
    </>
  );
}

/** What to do about the thing that comes next. */
export function NextActions({ item: { event } }: { item: TimedItem }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const openConversation = useOpenConversation()(event);
  const link = meetingLink(event);
  const room = event.own?.kind === 'appointment' && event.own.room && mx.getRoom(event.own.room);
  if (!link && !openConversation) return null;
  return (
    <div className={css.NextActions}>
      {room && <RoomCall room={room} />}
      {link && (
        <a
          className={classNames(css.Button, css.ButtonMain, css.ButtonLink)}
          href={link}
          target="_blank"
          rel="noreferrer noopener"
        >
          <Icon size="200" src={Icons.VideoCamera} />
          {t('Day.join')}
        </a>
      )}
      {openConversation && (
        <button
          type="button"
          className={classNames(css.Button, css.ButtonOnTint)}
          onClick={openConversation}
        >
          {t('Day.open_conversation')}
        </button>
      )}
    </div>
  );
}
