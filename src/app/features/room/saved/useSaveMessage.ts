import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAlive } from '../../../hooks/useAlive';
import { isSavedMessage, MAX_SAVED, SavedMessagesFullError } from './savedMessageList';
import { useSavedMessages } from './useSavedMessages';

/** Whether one message is saved, and the switch for it. `toggleSaved` tells whether it worked. */
export const useSaveMessage = (roomId: string, eventId: string) => {
  const { t } = useTranslation();
  const alive = useAlive();
  const { items, setSaved } = useSavedMessages();
  const [error, setError] = useState<string>();
  const message = { room_id: roomId, event_id: eventId };
  const saved = isSavedMessage(items, message);

  const toggleSaved = useCallback(async (): Promise<boolean> => {
    setError(undefined);
    try {
      await setSaved({ room_id: roomId, event_id: eventId }, !saved);
      return true;
    } catch (failure) {
      if (alive()) {
        setError(
          failure instanceof SavedMessagesFullError
            ? t('Room.saved.full', { count: MAX_SAVED })
            : t('Room.saved.failed')
        );
      }
      return false;
    }
  }, [t, alive, setSaved, roomId, eventId, saved]);

  return { saved, toggleSaved, error };
};
