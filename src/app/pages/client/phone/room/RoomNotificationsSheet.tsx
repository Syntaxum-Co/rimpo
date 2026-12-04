import React, { useState } from 'react';
import { Icon } from 'folds';
import { useTranslation } from 'react-i18next';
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

/** Translation keys of the notification modes. */
export const NOTIFICATION_MODE_LABELS: Record<RoomNotificationMode, string> = {
  [RoomNotificationMode.Unset]: 'Phone.notifications.default',
  [RoomNotificationMode.AllMessages]: 'Phone.notifications.all',
  [RoomNotificationMode.SpecialMessages]: 'Phone.notifications.mentions',
  [RoomNotificationMode.Mute]: 'Phone.notifications.mute',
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
  const { t } = useTranslation();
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
      setError(t('Phone.common.error_notifications'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={t('Phone.notifications.title')}>
      {MODES.map((mode) => (
        <ListRow
          key={mode}
          height={56}
          title={t(NOTIFICATION_MODE_LABELS[mode])}
          trailing={
            mode === current ? (
              <span role="img" aria-label={t('Phone.common.selected')} className={listCss.check}>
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
