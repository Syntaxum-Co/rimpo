import React, { useMemo, useState } from 'react';
import { Icon } from 'folds';
import { EventType, Room } from 'matrix-js-sdk';
import { RoomPinnedEventsEventContent } from 'matrix-js-sdk/lib/types';
import { useTranslation } from 'react-i18next';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import { useMediaAuthentication } from '../../../../hooks/useMediaAuthentication';
import { useRoomPinnedEvents } from '../../../../hooks/useRoomPinnedEvents';
import { useRoomEvent } from '../../../../hooks/useRoomEvent';
import { usePowerLevels } from '../../../../hooks/usePowerLevels';
import { useRoomCreators } from '../../../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../../../hooks/useRoomPermissions';
import { useIsDirectRoom } from '../../../../hooks/useRoom';
import { StateEvent } from '../../../../../types/matrix/room';
import { getMxIdLocalPart, mxcUrlToHttp } from '../../../../utils/matrix';
import { getMemberAvatarMxc, getMemberDisplayName, getStateEvent } from '../../../../utils/room';
import { nameInitials } from '../../../../utils/common';
import { timeDayMonthYear } from '../../../../utils/time';
import { UserAvatar } from '../../../../components/user-avatar';
import { BottomSheet, EmptyState, ListRow, Notice, SkeletonRows } from '../chrome';
import { PhoneAvatar } from '../chrome/PhoneAvatar';
import { iconButton } from '../chrome/chrome.css';
import { previewParts } from '../data/preview';
import { failureKey } from '../data/native';
import { previewInputFor } from '../hooks/usePreview';
import { usePreviewLabels } from '../hooks/usePreviewLabels';
import * as css from '../spaces/spaces.css';

type PinnedRowProps = {
  room: Room;
  eventId: string;
  canUnpin: boolean;
  onOpen: (roomId: string, eventId: string) => void;
  onError: (message: string) => void;
};

/** One pinned message: its sender and text; tapping it opens it in the room. */
function PinnedRow({ room, eventId, canUnpin, onOpen, onError }: PinnedRowProps) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const authenticated = useMediaAuthentication();
  const direct = useIsDirectRoom();
  const labels = usePreviewLabels();
  const event = useRoomEvent(room, eventId);
  const [unpinning, setUnpinning] = useState(false);

  // Cinny's unpin: the room's pinned list without this event.
  const unpin = () => {
    if (unpinning) return;
    setUnpinning(true);
    const content = getStateEvent(
      room,
      StateEvent.RoomPinnedEvents
    )?.getContent<RoomPinnedEventsEventContent>() ?? { pinned: [] };
    const next: RoomPinnedEventsEventContent = {
      pinned: content.pinned.filter((id) => id !== eventId),
    };
    mx.sendStateEvent(room.roomId, EventType.RoomPinnedEvents, next).catch((failure) => {
      setUnpinning(false);
      onError(t(failureKey(failure)));
    });
  };

  if (event === undefined) return <SkeletonRows count={1} avatar="person" />;

  const senderId = event?.getSender() ?? '';
  const name = event
    ? getMemberDisplayName(room, senderId) ?? getMxIdLocalPart(senderId) ?? senderId
    : t('Phone.pinned.unavailable');
  const text = event
    ? previewParts(previewInputFor(event, mx.getSafeUserId(), direct), labels).text ||
      t('Phone.pinned.no_text')
    : t('Phone.pinned.unavailable_text');
  const mxc = event ? getMemberAvatarMxc(room, senderId) : undefined;

  return (
    <li className={css.lobbyItem}>
      <div className={css.lobbyRow}>
        <ListRow
          height={72}
          leading={
            <PhoneAvatar size={36} shape="circle">
              <UserAvatar
                userId={senderId || eventId}
                src={
                  mxc
                    ? mxcUrlToHttp(mx, mxc, authenticated, 96, 96, 'crop') ?? undefined
                    : undefined
                }
                renderFallback={() => nameInitials(name)}
              />
            </PhoneAvatar>
          }
          title={name}
          subtitle={text}
          trailing={event ? timeDayMonthYear(event.getTs()) : undefined}
          onClick={event ? () => onOpen(room.roomId, eventId) : undefined}
        />
      </div>
      {canUnpin && (
        <button
          type="button"
          className={iconButton}
          aria-label={t('Phone.pinned.unpin')}
          aria-disabled={unpinning || undefined}
          onClick={unpin}
        >
          <Icon src={Icons.Cross} size="200" />
        </button>
      )}
    </li>
  );
}

function PinnedList({
  room,
  onOpen,
}: {
  room: Room;
  onOpen: (roomId: string, eventId: string) => void;
}) {
  const { t } = useTranslation();
  const mx = useMatrixClient();
  const pinned = useRoomPinnedEvents(room);
  const powerLevels = usePowerLevels(room);
  const creators = useRoomCreators(room);
  const permissions = useRoomPermissions(creators, powerLevels);
  const canUnpin = permissions.stateEvent(StateEvent.RoomPinnedEvents, mx.getSafeUserId());
  const [error, setError] = useState<string>();
  // Newest pins first, as Cinny lists them.
  const ids = useMemo(() => Array.from(pinned).reverse(), [pinned]);

  if (ids.length === 0) {
    return (
      <EmptyState
        icon={Icons.Pin}
        title={t('Phone.pinned.empty_title')}
        text={t('Phone.pinned.empty_text')}
      />
    );
  }
  return (
    <>
      {error && <Notice>{error}</Notice>}
      <ul className={css.lobbyList}>
        {ids.map((eventId) => (
          <PinnedRow
            key={eventId}
            room={room}
            eventId={eventId}
            canUnpin={canUnpin}
            onOpen={onOpen}
            onError={setError}
          />
        ))}
      </ul>
    </>
  );
}

type PinnedSheetProps = {
  room: Room;
  open: boolean;
  onClose: () => void;
  /** Opens the message in the room; the caller closes the sheet first. */
  onOpen: (roomId: string, eventId: string) => void;
};

/** Pinned messages as a native list in a sheet, in place of Cinny's pin menu. */
export function PinnedSheet({ room, open, onClose, onOpen }: PinnedSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} title={t('Phone.room.pinned')}>
      <PinnedList room={room} onOpen={onOpen} />
    </BottomSheet>
  );
}
