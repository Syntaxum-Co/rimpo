import React from 'react';
import { Room } from 'matrix-js-sdk';
import { Avatar, toRem } from 'folds';
import { UserAvatar } from '../../../../components/user-avatar';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { getMemberAvatarMxc, getMemberDisplayName } from '../../../../utils/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../../utils/matrix';
import { nameInitials } from '../../../../utils/common';
import * as css from './call.css';

/** A call member's display name in the room, or their localpart. */
export const useCallName = (room: Room, userId: string): string =>
  getMemberDisplayName(room, userId) ?? getMxIdLocalPart(userId) ?? userId;

type CallFaceProps = {
  room: Room;
  userId: string;
  size: number;
  className?: string;
};

/** One person of a call as a circle: their picture, or their initials on their own hue. */
export function CallFace({ room, userId, size, className }: CallFaceProps) {
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const name = useCallName(room, userId);
  const mxc = getMemberAvatarMxc(room, userId);
  const src = mxc ? mxcUrlToHttp(mx, mxc, authenticated, 96, 96, 'crop') ?? undefined : undefined;
  return (
    <Avatar
      className={className ?? css.face}
      style={{ width: toRem(size), height: toRem(size), fontSize: toRem(size * 0.4) }}
      data-call-face={userId}
    >
      <UserAvatar
        userId={userId}
        src={src}
        alt={name}
        renderFallback={() => <span className={css.faceInitials}>{nameInitials(name)}</span>}
      />
    </Avatar>
  );
}

/** Up to `max` people of a call as overlapping circles, then "+N". */
export function CallFaces({
  room,
  people,
  size = 28,
  max = 3,
}: {
  room: Room;
  people: string[];
  size?: number;
  max?: number;
}) {
  const more = people.length - max;
  return (
    <span className={css.faces} aria-hidden>
      {people.slice(0, max).map((userId) => (
        <CallFace key={userId} room={room} userId={userId} size={size} />
      ))}
      {more > 0 && <span className={css.faceMore}>+{more}</span>}
    </span>
  );
}
