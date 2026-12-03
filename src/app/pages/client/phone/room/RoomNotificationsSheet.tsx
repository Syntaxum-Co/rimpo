import React, { useState } from 'react';
import { Icon } from 'folds';
import { Icons } from '../../../../icons';
import { useMatrixClient } from '../../../../hooks/useMatrixClient';
import {
  getRoomNotificationMode,
  RoomNotificationMode,
  setRoomNotificationPreference,
  useRoomsNotificationPreferencesContext,
} from '../../../../hooks/useRoomsNotificationPreferences';
import { haptic } from '../../../../plugins/android/ui';
import { BottomSheet, ListRow } from '../chrome';
import * as listCss from '../conversations/conversations.css';

export const NOTIFICATION_MODE_LABELS: Record<RoomNotificationMode, string> = {
  [RoomNotificationMode.Unset]: 'Default',
  [RoomNotificationMode.AllMessages]: 'All messages',
  [RoomNotificationMode.SpecialMessages]: 'Mentions and keywords',
  [RoomNotificationMode.Mute]: 'Mute',
};

const MODES = [
  RoomNotificationMode.Unset,
  RoomNotificationMode.AllMessages,
  RoomNotificationMode.SpecialMessages,
  RoomNotificationMode.Mute,
];

/** The room's current notification mode, from push rules. */
export const useRoomNotificationMode = (roomId: string): RoomNotificationMode =>
  getRoomNotificationMode(useRoomsNotificationPreferencesContext(), roomId);

type RoomNotificationsSheetProps = {
  roomId: string;
  open: boolean;
  onClose: () => void;
};

/** Notifications for one room: Default, All messages, Mentions and keywords, or Mute. */
export function RoomNotificationsSheet({ roomId, open, onClose }: RoomNotificationsSheetProps) {
  const mx = useMatrixClient();
  const current = useRoomNotificationMode(roomId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const choose = async (mode: RoomNotificationMode) => {
    if (busy) return;
    haptic('tick');
    if (mode === current) {
      onClose();
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await setRoomNotificationPreference(mx, roomId, mode, current);
      onClose();
    } catch {
      setError('Couldn’t change notifications. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Notifications">
      {MODES.map((mode) => (
        <ListRow
          key={mode}
          height={56}
          title={NOTIFICATION_MODE_LABELS[mode]}
          trailing={
            mode === current ? (
              <span role="img" aria-label="Selected" className={listCss.check}>
                <Icon src={Icons.Check} size="200" />
              </span>
            ) : undefined
          }
          onClick={() => choose(mode)}
        />
      ))}
      {error && <div className={`${listCss.confirm} ${listCss.error}`}>{error}</div>}
    </BottomSheet>
  );
}
