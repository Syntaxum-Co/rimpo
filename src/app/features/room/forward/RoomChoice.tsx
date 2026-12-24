import React, { useMemo, useState } from 'react';
import { Avatar, Icon, Input, Text } from 'folds';
import classNames from 'classnames';
import { useAtomValue } from 'jotai';
import { Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { mDirectAtom } from '../../../state/mDirectList';
import { useDirects, useRooms } from '../../../state/hooks/roomList';
import { NotesFace } from '../../notes/NotesFace';
import { NOTES_CHOICE, useNotesChoice } from '../../notes/notesChoice';
import { notesRoomIdAtom } from '../../../state/notesRoom';
import { RoomAvatar } from '../../../components/room-avatar';
import { UserAvatar } from '../../../components/user-avatar';
import { factoryRoomIdByActivity } from '../../../utils/sort';
import { getDirectRoomAvatarUrl, getRoomAvatarUrl } from '../../../utils/room';
import { nameInitials } from '../../../utils/common';
import * as css from './ForwardPicker.css';

// Enough to scroll through; anything else is found by its name.
const MAX_SHOWN = 60;

type RoomOptionProps = {
  room: Room;
  direct: boolean;
  selected: boolean;
  onSelect: (roomId: string) => void;
};
function RoomOption({ room, direct, selected, onSelect }: RoomOptionProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const allowed = room.maySendMessage();
  const userId = direct ? room.guessDMUserId() : undefined;
  let note: string | undefined;
  if (!allowed) note = t('Room.forward.no_permission');
  else if (room.hasEncryptionStateEvent()) note = t('Room.forward.encrypted');

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={!allowed}
      className={css.Option}
      onClick={() => onSelect(room.roomId)}
    >
      <Avatar size="300" radii={direct ? 'Pill' : '300'}>
        {userId ? (
          <UserAvatar
            userId={userId}
            src={getDirectRoomAvatarUrl(mx, room, 96, authenticated)}
            alt={room.name}
          />
        ) : (
          <RoomAvatar
            roomId={room.roomId}
            src={getRoomAvatarUrl(mx, room, 96, authenticated)}
            alt={room.name}
            renderFallback={() => (
              <Text as="span" size="H6">
                {nameInitials(room.name)}
              </Text>
            )}
          />
        )}
      </Avatar>
      <span className={css.OptionName}>{room.name}</span>
      {note && <span className={css.OptionNote}>{note}</span>}
      <span className={classNames(css.OptionMark, selected && css.OptionMarkOn)} aria-hidden>
        {selected && <Icon size="50" src={Icons.Check} />}
      </span>
    </button>
  );
}

/** The conversation with oneself, first in the list. Its room is created when something is sent there. */
function NotesOption({ selected, onSelect }: Pick<RoomOptionProps, 'selected' | 'onSelect'>) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={css.Option}
      onClick={() => onSelect(NOTES_CHOICE)}
    >
      <Avatar size="300" radii="Pill">
        <NotesFace />
      </Avatar>
      <span className={css.OptionName}>{t('SelfChat.title')}</span>
      <span className={css.OptionNote}>{t('SelfChat.only_you')}</span>
      <span className={classNames(css.OptionMark, selected && css.OptionMarkOn)} aria-hidden>
        {selected && <Icon size="50" src={Icons.Check} />}
      </span>
    </button>
  );
}

/**
 * The rooms and people a message can go to, most recent first, found by name. The
 * conversation with oneself is not among them: the lists show it first.
 */
export const useRoomChoices = (query: string): Room[] => {
  const mx = useMatrixClient();
  const mDirects = useAtomValue(mDirectAtom);
  const rooms = useRooms(mx, allRoomsAtom, mDirects);
  const directs = useDirects(mx, allRoomsAtom, mDirects);
  const notesRoomId = useAtomValue(notesRoomIdAtom);

  // Sorted once: rows must not move under the finger when a message arrives.
  const [sorted] = useState(() => [...rooms, ...directs].sort(factoryRoomIdByActivity(mx)));
  return useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return sorted
      .filter((id) => id !== notesRoomId)
      .map((id) => mx.getRoom(id))
      .filter(
        (option): option is Room =>
          !!option && (!term || option.name.toLocaleLowerCase().includes(term))
      )
      .slice(0, MAX_SHOWN);
  }, [mx, sorted, query, notesRoomId]);
};

type RoomChoiceProps = {
  /** Accessible name of the list. */
  label: string;
  selectedId: string | undefined;
  /** Called with a room's ID, or `NOTES_CHOICE`. */
  onSelect: (roomId: string) => void;
};

/** Search and list of the rooms and people a message can go to, most recent first. */
export function RoomChoice({ label, selectedId, onSelect }: RoomChoiceProps) {
  const { t } = useTranslation();
  const mDirects = useAtomValue(mDirectAtom);
  const [query, setQuery] = useState('');
  const shown = useRoomChoices(query);
  const notes = useNotesChoice(query);

  return (
    <>
      <Input
        className={css.Search}
        variant="Background"
        size="400"
        radii="300"
        outlined
        value={query}
        onChange={(evt) => setQuery(evt.currentTarget.value)}
        placeholder={t('Room.forward.search')}
        aria-label={t('Room.forward.search')}
        before={<Icon size="50" src={Icons.Search} />}
      />
      <div className={css.Options} role="radiogroup" aria-label={label}>
        {notes && <NotesOption selected={selectedId === NOTES_CHOICE} onSelect={onSelect} />}
        {shown.map((option) => (
          <RoomOption
            key={option.roomId}
            room={option}
            direct={mDirects.has(option.roomId)}
            selected={option.roomId === selectedId}
            onSelect={onSelect}
          />
        ))}
        {shown.length === 0 && !notes && <p className={css.Empty}>{t('Room.forward.none')}</p>}
      </div>
    </>
  );
}
