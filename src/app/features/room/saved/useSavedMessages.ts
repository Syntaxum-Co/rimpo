import { useCallback, useMemo } from 'react';
import { MatrixClient } from 'matrix-js-sdk';
import { useMatrixClient } from '../../../hooks/useMatrixClient';
import { useAccountData } from '../../../hooks/useAccountData';
import {
  parseSavedMessages,
  SAVED_MESSAGES_EVENT,
  SavedMessage,
  updateSavedMessages,
} from './savedMessageList';

// Each write replaces the whole list, so they go one after another on top of the last result.
let lastWrite: Promise<unknown> = Promise.resolve();

const writeSaved = (mx: MatrixClient, message: SavedMessage, save: boolean): Promise<void> => {
  const write = lastWrite.then(async () => {
    const current = mx.getAccountData(SAVED_MESSAGES_EVENT as any)?.getContent();
    // Resolves once the change came back over sync, so the next write reads it.
    await mx.setAccountData(
      SAVED_MESSAGES_EVENT as any,
      updateSavedMessages(current, message, save) as any
    );
  });
  lastWrite = write.catch(() => undefined);
  return write;
};

export const useSavedMessages = () => {
  const mx = useMatrixClient();
  const event = useAccountData(SAVED_MESSAGES_EVENT);
  const items = useMemo(() => parseSavedMessages(event?.getContent()), [event]);
  const setSaved = useCallback(
    (message: SavedMessage, save: boolean) => writeSaved(mx, message, save),
    [mx]
  );
  return { items, setSaved };
};
