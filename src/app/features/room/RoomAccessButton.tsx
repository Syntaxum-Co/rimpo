import React from 'react';
import { Icon, Text } from 'folds';
import { Room, RoomMember } from 'matrix-js-sdk';
import { useRoomAccessFacts } from './info/useRoomAccessFacts';
import * as css from './RoomAccessButton.css';

/** One line in the header that says who can read the room; it opens the facts behind it. */
export function RoomAccessButton({
  room,
  members,
  personName,
  expanded,
  onClick,
}: {
  room: Room;
  members: RoomMember[];
  /** Direct chats: the other person, named instead of "people here". */
  personName?: string;
  expanded: boolean;
  onClick: () => void;
}) {
  const { icon, summary } = useRoomAccessFacts(room, members, personName);
  return (
    <button type="button" className={css.AccessButton} aria-expanded={expanded} onClick={onClick}>
      <Icon size="50" src={icon} />
      <Text as="span" size="Inherit" truncate>
        {summary}
      </Text>
    </button>
  );
}
