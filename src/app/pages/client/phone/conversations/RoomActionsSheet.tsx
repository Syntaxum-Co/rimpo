import React, { useEffect, useState } from 'react';
import classNames from 'classnames';
import { Icon, IconSrc } from 'folds';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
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
import { useRoomNavigate } from '../../../../hooks/useRoomNavigate';
import { afterLayersClose, BottomSheet, ListRow } from '../chrome';
import { roomInfoPath } from '../data/roomInfo';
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

/**
 * Long-press actions on a conversation: Room info (settings, invites, members), Mark as read,
 * Mute, Favorite and Leave (confirmed).
 */
export function RoomActionsSheet({ roomId, onClose }: RoomActionsSheetProps) {
  const mx = useMatrixClient();
  const { t } = useTranslation();
  const [hideActivity] = useSetting(settingsAtom, 'hideActivity');
  const preferences = useRoomsNotificationPreferencesContext();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const navigate = useNavigate();
  const { getRoomNavigatePath } = useRoomNavigate();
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
    run(() => markAsRead(mx, room.roomId, hideActivity), t('Phone.roomActions.error_read'));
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
      t('Phone.common.error_notifications')
    );
  };

  const handleFavorite = () => {
    haptic('tick');
    run(
      () =>
        favorite
          ? mx.deleteRoomTag(room.roomId, FAVORITE_TAG)
          : mx.setRoomTag(room.roomId, FAVORITE_TAG, {}),
      t('Phone.roomActions.error_favorite')
    );
  };

  const handleLeave = () => {
    haptic('confirm');
    run(() => mx.leave(room.roomId), t('Phone.common.error_leave'));
  };

  return (
    <BottomSheet open={!!roomId} onClose={onClose} title={room.name}>
      {confirmLeave ? (
        <div className={css.confirm}>
          <span>{t('Phone.roomActions.leave_confirm', { name: room.name })}</span>
          {error && <span className={css.error}>{error}</span>}
          <div className={css.confirmActions}>
            <button type="button" className={css.flatButton} onClick={() => setConfirmLeave(false)}>
              {t('Phone.common.cancel')}
            </button>
            <button
              type="button"
              className={css.criticalButton}
              aria-disabled={busy}
              onClick={handleLeave}
            >
              {busy ? t('Phone.common.leaving') : t('Phone.common.leave')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <ActionRow
            icon={Icons.Info}
            label={t('Phone.room.info')}
            onClick={() => {
              const path = roomInfoPath(getRoomNavigatePath(room.roomId));
              onClose();
              afterLayersClose(() => navigate(path));
            }}
          />
          <ActionRow
            icon={Icons.CheckTwice}
            label={t('Phone.roomActions.mark_read')}
            onClick={handleMarkAsRead}
          />
          <ActionRow
            icon={muted ? Icons.Bell : Icons.BellOff}
            label={muted ? t('Phone.roomActions.unmute') : t('Phone.roomActions.mute')}
            onClick={handleMute}
          />
          <ActionRow
            icon={Icons.Star}
            label={favorite ? t('Phone.roomActions.unfavorite') : t('Phone.roomActions.favorite')}
            onClick={handleFavorite}
          />
          <ActionRow
            icon={Icons.LogOut}
            label={t('Phone.common.leave')}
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
