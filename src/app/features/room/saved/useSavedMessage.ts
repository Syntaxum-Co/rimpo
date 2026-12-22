import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { useRoomEvent } from '../../../hooks/useRoomEvent';
import { getMemberAvatarMxc, getMemberDisplayName } from '../../../utils/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../utils/matrix';
import { messagePreviewText } from '../../../utils/previewText';

/** What a saved row shows, read from the room. `undefined` while the message loads. */
export const useSavedMessage = (room: Room, eventId: string) => {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const mEvent = useRoomEvent(room, eventId);
  if (mEvent === undefined) return undefined;
  if (mEvent === null || mEvent.isRedacted()) {
    return {
      available: false,
      senderId: eventId,
      sender: t('Room.saved.unavailable'),
      text: t('Room.saved.unavailable_text'),
    };
  }
  const senderId = mEvent.getSender() ?? '';
  const mxc = getMemberAvatarMxc(room, senderId);
  return {
    available: true,
    senderId,
    sender: getMemberDisplayName(room, senderId) ?? getMxIdLocalPart(senderId) ?? senderId,
    avatarUrl: mxc ? mxcUrlToHttp(mx, mxc, authenticated, 96, 96, 'crop') ?? undefined : undefined,
    text:
      mEvent.isEncrypted() && !mEvent.getClearContent()
        ? t('Room.saved.encrypted')
        : messagePreviewText(mEvent.getContent()) || t('Room.saved.no_text'),
    ts: mEvent.getTs(),
  };
};
