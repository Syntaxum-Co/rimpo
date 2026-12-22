import React from 'react';
import { Room } from 'matrix-js-sdk';
import { useMatrixClient } from '../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { guessDmRoomUserId } from '../../utils/matrix';
import { getDirectRoomAvatarUrl } from '../../utils/room';
import { UserAvatar } from './UserAvatar';

/** The person of a direct message, in the color they have everywhere else. */
export function DirectAvatar({ room, name = room.name }: { room: Room; name?: string }) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  return (
    <UserAvatar
      userId={guessDmRoomUserId(room, mx.getSafeUserId())}
      src={getDirectRoomAvatarUrl(mx, room, 96, authenticated)}
      alt={name}
    />
  );
}
