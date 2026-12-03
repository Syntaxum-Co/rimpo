import React, { useEffect, useState } from 'react';
import classNames from 'classnames';
import { Icon, IconSrc } from 'folds';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import {
  getRoomNotificationMode,
  RoomNotificationMode,
  setRoomNotificationPreference,
  useRoomsNotificationPreferencesContext,
} from '../../../../hooks/useRoomsNotificationPreferences';
import { useSetting } from '../../../../state/hooks/settings';
import { settingsAtom } from '../../../../state/settings';
import { markAsRead } from '../../../../utils/notifications';
import { haptic } from '../../../../plugins/android/ui';
import { BottomSheet, ListRow } from '../chrome';
import * as css from './conversations.css';

const FAVORITE_TAG = 'm.favourite';

/** A 56 dp sheet action with a leading icon; `critical` colors it as destructive. */
export function ActionRow({
  icon,
  label,
  critical,
  onClick,
}: {
  icon: IconSrc;
  label: string;
  critical?: boolean;
  onClick: () => void;
}) {
  return (
    <ListRow
      height={56}
      leading={
        <span className={classNames(css.sheetIcon, critical && css.sheetCritical)}>
          <Icon src={icon} size="200" />
        </span>
      }
      title={<span className={classNames(critical && css.sheetCritical)}>{label}</span>}
      onClick={onClick}
    />
  );
}

type RoomActionsSheetProps = {
  /** The room the sheet acts on; the sheet is open while set. */
  roomId?: string;
  onClose: () => void;
};

/** Long-press actions on a conversation: Mark as read, Mute, Favorite and Leave (confirmed). */
export function RoomActionsSheet({ roomId, onClose }: RoomActionsSheetProps) {
  const mx = useMatrixClient();
  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');
  const preferences = useRoomsNotificationPreferencesContext();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Keeps the title and rows while the sheet slides out after `roomId` is cleared.
  const [shownId, setShownId] = useState(roomId);

  useEffect(() => {
    if (!roomId) return;
    setShownId(roomId);
    setConfirmLeave(false);
    setBusy(false);
    setError(undefined);
  }, [roomId]);

  const id = roomId ?? shownId;
  const room = id ? mx.getRoom(id) : null;
  if (!room) return null;

  const mode = getRoomNotificationMode(preferences, room.roomId);
  const muted = mode === RoomNotificationMode.Mute;
  const favorite = room.tags[FAVORITE_TAG] !== undefined;

  const run = async (action: () => Promise<unknown>, failure: string) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await action();
      onClose();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  const handleMarkAsRead = () => {
    run(
      () => markAsRead(mx, room.roomId, hideActivity),
      'Couldn’t mark the room as read. Try again.'
    );
  };

  const handleMute = () => {
    haptic('tick');
    run(
      () =>
        setRoomNotificationPreference(
          mx,
          room.roomId,
          muted ? RoomNotificationMode.Unset : RoomNotificationMode.Mute,
          mode
        ),
      'Couldn’t change notifications. Try again.'
    );
  };

  const handleFavorite = () => {
    haptic('tick');
    run(
      () =>
        favorite
          ? mx.deleteRoomTag(room.roomId, FAVORITE_TAG)
          : mx.setRoomTag(room.roomId, FAVORITE_TAG, {}),
      'Couldn’t update favorites. Try again.'
    );
  };

  const handleLeave = () => {
    haptic('confirm');
    run(() => mx.leave(room.roomId), 'Couldn’t leave the room. Try again.');
  };

  return (
    <BottomSheet open={!!roomId} onClose={onClose} title={room.name}>
      {confirmLeave ? (
        <div className={css.confirm}>
          <span>Leave {room.name}? You will stop getting its messages.</span>
          {error && <span className={css.error}>{error}</span>}
          <div className={css.confirmActions}>
            <button type="button" className={css.flatButton} onClick={() => setConfirmLeave(false)}>
              Cancel
            </button>
            <button
              type="button"
              className={css.criticalButton}
              aria-disabled={busy}
              onClick={handleLeave}
            >
              {busy ? 'Leaving…' : 'Leave'}
            </button>
          </div>
        </div>
      ) : (
        <>
          <ActionRow icon={Icons.CheckTwice} label="Mark as read" onClick={handleMarkAsRead} />
          <ActionRow
            icon={muted ? Icons.Bell : Icons.BellOff}
            label={muted ? 'Unmute' : 'Mute'}
            onClick={handleMute}
          />
          <ActionRow
            icon={Icons.Star}
            label={favorite ? 'Remove from favorites' : 'Favorite'}
            onClick={handleFavorite}
          />
          <ActionRow
            icon={Icons.LogOut}
            label="Leave"
            critical
            onClick={() => {
              setError(undefined);
              setConfirmLeave(true);
            }}
          />
          {error && <div className={classNames(css.confirm, css.error)}>{error}</div>}
        </>
      )}
    </BottomSheet>
  );
}
