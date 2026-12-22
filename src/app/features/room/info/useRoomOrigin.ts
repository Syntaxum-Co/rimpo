import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { StateEvent } from '../../../../types/matrix/room';
import { getMemberDisplayName, getStateEvent } from '../../../utils/room';
import { getMxIdLocalPart } from '../../../utils/matrix';

/** "Created by Ana · 21 Dec 2026", in the app's language. */
export const useRoomOrigin = (room: Room): string | undefined => {
  const { t, i18n } = useTranslation();
  const create = getStateEvent(room, StateEvent.RoomCreate);
  const creatorId = create?.getSender();
  if (!create || !creatorId) return undefined;
  return t('Room.intro.created', {
    name: getMemberDisplayName(room, creatorId) ?? getMxIdLocalPart(creatorId) ?? creatorId,
    date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(create.getTs()),
  });
};
