import React, { ReactNode } from 'react';
import { Avatar, toRem } from 'folds';
import { RoomAvatar, TintedInitials } from '../../../../components/room-avatar';
import { NotesFace } from '../../../../features/notes/NotesFace';
import { useIsNotes } from '../../../../features/notes/useNotes';
import { UserAvatar } from '../../../../components/user-avatar';
import * as css from './chrome.css';

type PhoneAvatarProps = {
  size: 32 | 36 | 48 | 64 | 96;
  shape: keyof typeof css.avatarShape;
  children: ReactNode;
};

/** A folds avatar at a phone size: 48 dp in lists, 32 dp in the bar and sheets. */
export function PhoneAvatar({ size, shape, children }: PhoneAvatarProps) {
  return (
    <Avatar
      aria-hidden
      className={css.avatarShape[shape]}
      style={{ width: toRem(size), height: toRem(size), fontSize: toRem(size * 0.4) }}
    >
      {children}
    </Avatar>
  );
}

type ConversationFaceProps = {
  roomId: string;
  name: string;
  src?: string;
  /** The other person of a direct message, who has the same color here as on their messages. */
  userId?: string;
};

/** What stands for a conversation in its avatar: the person, the room, or the notes. */
export function ConversationFace({ roomId, name, src, userId }: ConversationFaceProps) {
  const notes = useIsNotes(roomId);
  if (notes) return <NotesFace />;
  if (userId) return <UserAvatar userId={userId} src={src} alt={name} />;
  return (
    <RoomAvatar
      roomId={roomId}
      src={src}
      renderFallback={() => <TintedInitials id={roomId} name={name} />}
    />
  );
}
