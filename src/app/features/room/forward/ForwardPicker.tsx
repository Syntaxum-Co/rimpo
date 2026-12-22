import React, { FormEvent, useCallback, useMemo, useState } from 'react';
import { Avatar, Icon, Input, Text } from 'folds';
import classNames from 'classnames';
import { useAtomValue } from 'jotai';
import { MatrixEvent, Room } from 'matrix-js-sdk';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../icons';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { useAlive } from '../../../hooks/useAlive';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { mDirectAtom } from '../../../state/mDirectList';
import { useDirects, useRooms } from '../../../state/hooks/roomList';
import { RoomAvatar } from '../../../components/room-avatar';
import { UserAvatar } from '../../../components/user-avatar';
import { haptic } from '../../../plugins/android/ui';
import { factoryRoomIdByActivity } from '../../../utils/sort';
import { getDirectRoomAvatarUrl, getRoomAvatarUrl } from '../../../utils/room';
import { nameInitials } from '../../../utils/common';
import { messagePreviewText } from '../../../utils/previewText';
import { getForwardContent, getLatestContent } from './forwardContent';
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

type ForwardPickerProps = {
  room: Room;
  mEvent: MatrixEvent;
  onDone: () => void;
};

/**
 * Picks one room or person and sends them a copy of a message. Leaving an encrypted room is
 * said right above the button that does it.
 */
export function ForwardPicker({ room, mEvent, onDone }: ForwardPickerProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const alive = useAlive();
  const mDirects = useAtomValue(mDirectAtom);
  const rooms = useRooms(mx, allRoomsAtom, mDirects);
  const directs = useDirects(mx, allRoomsAtom, mDirects);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  // Sorted once: rows must not move under the finger when a message arrives.
  const [sorted] = useState(() => [...rooms, ...directs].sort(factoryRoomIdByActivity(mx)));
  const shown = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return sorted
      .map((id) => mx.getRoom(id))
      .filter(
        (option): option is Room =>
          !!option && (!term || option.name.toLocaleLowerCase().includes(term))
      )
      .slice(0, MAX_SHOWN);
  }, [mx, sorted, query]);

  const content = useMemo(() => getLatestContent(room, mEvent), [room, mEvent]);
  const preview = messagePreviewText(content);
  const target = selectedId ? mx.getRoom(selectedId) ?? undefined : undefined;
  const leavesEncryption =
    !!target && room.hasEncryptionStateEvent() && !target.hasEncryptionStateEvent();

  const select = useCallback((roomId: string) => {
    setSelectedId(roomId);
    setFailed(false);
  }, []);

  const send = async (evt: FormEvent) => {
    evt.preventDefault();
    if (!target || sending) return;
    setSending(true);
    setFailed(false);
    try {
      await mx.sendEvent(target.roomId, mEvent.getType() as any, getForwardContent(content) as any);
      haptic('confirm');
      if (alive()) onDone();
    } catch {
      if (alive()) setFailed(true);
    } finally {
      if (alive()) setSending(false);
    }
  };

  let sendLabel = t('Room.forward.send');
  if (sending) sendLabel = t('Room.forward.sending');
  else if (leavesEncryption) sendLabel = t('Room.forward.warn_send');

  return (
    <form className={css.Picker} onSubmit={send}>
      {preview && <p className={css.Preview}>{preview}</p>}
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
      <div className={css.Options} role="radiogroup" aria-label={t('Room.forward.list')}>
        {shown.map((option) => (
          <RoomOption
            key={option.roomId}
            room={option}
            direct={mDirects.has(option.roomId)}
            selected={option.roomId === selectedId}
            onSelect={select}
          />
        ))}
        {shown.length === 0 && <p className={css.Empty}>{t('Room.forward.none')}</p>}
      </div>
      <div className={css.Footer}>
        {leavesEncryption && target && (
          <p className={css.Warning} role="alert">
            <Icon size="100" src={Icons.LockOpen} />
            <span>
              <strong>{t('Room.forward.warn_title')}</strong>{' '}
              {t('Room.forward.warn_text', { room: target.name })}
            </span>
          </p>
        )}
        {failed && (
          <p className={css.Failed} role="alert">
            {t('Room.forward.failed')}
          </p>
        )}
        <button type="submit" className={css.Send} disabled={!target || sending}>
          {sendLabel}
        </button>
      </div>
    </form>
  );
}
