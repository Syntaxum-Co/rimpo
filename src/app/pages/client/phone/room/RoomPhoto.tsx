import React from 'react';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useRoomAvatar, useRoomName } from '../../../../hooks/useRoomMeta';
import { usePowerLevels } from '../../../../hooks/usePowerLevels';
import { useRoomCreators } from '../../../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../../../hooks/useRoomPermissions';
import { StateEvent } from '../../../../../types/matrix/room';
import { mxcUrlToHttp } from '../../../../utils/matrix';
import { nameInitials } from '../../../../utils/common';
import { RoomAvatar, TintedInitials } from '../../../../components/room-avatar';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { failureKey } from '../data/native';
import { PhotoEditor } from '../settings/PhotoEditor';

/** A room's or space's photo, with the way to change it for who has the power level. */
export function RoomPhoto({ room }: { room: Room }) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const name = useRoomName(room);
  const mxc = useRoomAvatar(room);
  const permissions = useRoomPermissions(useRoomCreators(room), usePowerLevels(room));
  const isSpace = room.isSpaceRoom();

  return (
    <PhotoEditor
      canChange={permissions.stateEvent(StateEvent.RoomAvatar, mx.getSafeUserId())}
      hasPhoto={!!mxc}
      title={isSpace ? t('Phone.roomSettings.space_photo') : t('Phone.roomSettings.photo')}
      removeTitle={t('Phone.roomSettings.remove_photo_title')}
      removeText={t('Phone.roomSettings.remove_photo_text')}
      failureText={(error) => t(failureKey(error))}
      onSave={(url) =>
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        mx.sendStateEvent(room.roomId, StateEvent.RoomAvatar as any, url ? { url } : {})
      }
    >
      <PhoneAvatar size={96} shape="square">
        <RoomAvatar
          roomId={room.roomId}
          src={
            mxc ? mxcUrlToHttp(mx, mxc, authenticated, 192, 192, 'crop') ?? undefined : undefined
          }
          alt={name}
          renderFallback={() =>
            isSpace ? nameInitials(name) : <TintedInitials id={room.roomId} name={name} />
          }
        />
      </PhoneAvatar>
    </PhotoEditor>
  );
}
