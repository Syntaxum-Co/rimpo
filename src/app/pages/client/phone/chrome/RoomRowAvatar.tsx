import React from 'react';
import { useAtomValue } from 'jotai';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { mDirectAtom } from '../../../../state/mDirectList';
import { getDirectRoomAvatarUrl, getRoomAvatarUrl } from '../../../../utils/room';
import { RoomAvatar } from '../../../../components/room-avatar';
import { PhoneAvatar, TintedInitials } from '../conversations/SpaceSwitcherSheet';

/** A room's 48 dp avatar as in Chats: a rounded square, or a circle for direct messages. */
export function RoomRowAvatar({ roomId, size = 48 }: { roomId: string; size?: 32 | 48 }) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const directs = useAtomValue(mDirectAtom);
  const room = mx.getRoom(roomId);
  if (!room) return null;
  const direct = directs.has(roomId);
  return (
    <PhoneAvatar size={size} shape={direct ? 'circle' : 'square'}>
      <RoomAvatar
        roomId={roomId}
        src={
          direct
            ? getDirectRoomAvatarUrl(mx, room, 96, authenticated)
            : getRoomAvatarUrl(mx, room, 96, authenticated)
        }
        renderFallback={() => <TintedInitials id={roomId} name={room.name} />}
      />
    </PhoneAvatar>
  );
}
