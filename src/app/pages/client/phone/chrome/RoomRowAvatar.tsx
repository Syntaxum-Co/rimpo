import React from 'react';
import { useAtomValue } from 'jotai';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { mDirectAtom } from '../../../../state/mDirectList';
import { getDirectRoomAvatarUrl, getRoomAvatarUrl } from '../../../../utils/room';
import { PhoneAvatar, ConversationFace } from './PhoneAvatar';

/** A room's 48 dp avatar as in Rooms: a rounded square, or a circle for direct messages. */
export function RoomRowAvatar({ roomId, size = 48 }: { roomId: string; size?: 32 | 48 }) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const directs = useAtomValue(mDirectAtom);
  const room = mx.getRoom(roomId);
  if (!room) return null;
  const direct = directs.has(roomId);
  return (
    <PhoneAvatar size={size} shape={direct ? 'circle' : 'square'}>
      <ConversationFace
        roomId={roomId}
        src={
          direct
            ? getDirectRoomAvatarUrl(mx, room, 96, authenticated)
            : getRoomAvatarUrl(mx, room, 96, authenticated)
        }
        name={room.name}
        userId={direct ? room.guessDMUserId() : undefined}
      />
    </PhoneAvatar>
  );
}
